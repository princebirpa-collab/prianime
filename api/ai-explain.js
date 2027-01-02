/**
 * PRI AI - synopsis explanation endpoint (/api/ai-explain).
 *
 * POST { title, synopsis, genres, language } -> { ok, explanation, provider, language }
 * Provider priority: Gemini, Groq, OpenRouter, OpenAI. Keys stay server-side.
 */

const AI_LANGUAGES = [
  "English", "Hindi", "Spanish", "French", "German", "Japanese", "Korean",
  "Portuguese", "Arabic", "Russian", "Chinese", "Italian", "Turkish",
  "Indonesian", "Thai", "Vietnamese", "Filipino", "Malay",
];

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  return body && typeof body === "object" && !Array.isArray(body) ? body : {};
}

function cleanText(value, limit) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

function buildPrompt({ title, synopsis, genres, language }) {
  return [
    "You are PRI AI, the built-in anime explainer for PRI-ANIME.",
    "Explain the anime below for a viewer who wants to understand it before or after watching.",
    `Write in ${language}. Use 2 short paragraphs (90-140 words total), plain text only: no markdown, no headings, no bullet points.`,
    "First say what kind of story it is and what the premise is about, then mention its tone, appeal and who would enjoy it. Do not invent facts that are not supported by the synopsis.",
    "",
    `Title: ${title}`,
    genres ? `Genres: ${genres}` : "",
    `Synopsis: ${synopsis || "(not provided)"}`,
  ].filter(Boolean).join("\n");
}

async function callGemini(key, model, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.6, maxOutputTokens: 400 },
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(cleanText(data?.error?.message, 240) || `Gemini request failed (${response.status}).`);
  const text = (data?.candidates?.[0]?.content?.parts || []).map((part) => part?.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned an empty response.");
  return text;
}

async function callOpenAiCompatible(url, key, model, prompt, extraHeaders = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, ...extraHeaders },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      max_tokens: 400,
      messages: [
        { role: "system", content: "You are PRI AI, the built-in anime explainer for PRI-ANIME. Reply with plain text only." },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(cleanText(data?.error?.message, 240) || `AI provider request failed (${response.status}).`);
  const text = String(data?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error("The AI provider returned an empty response.");
  return text;
}

function configuredProviders(prompt) {
  const env = process.env || {};
  const shared = cleanText(env.AI_MODEL, 80);
  const list = [];
  const geminiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;

  if (geminiKey) list.push({
    name: "gemini",
    run: () => callGemini(geminiKey, shared || cleanText(env.GEMINI_MODEL, 80) || "gemini-flash-latest", prompt),
  });
  if (env.GROQ_API_KEY) list.push({
    name: "groq",
    run: () => callOpenAiCompatible("https://api.groq.com/openai/v1/chat/completions", env.GROQ_API_KEY,
      shared || cleanText(env.GROQ_MODEL, 80) || "llama-3.3-70b-versatile", prompt),
  });
  if (env.OPENROUTER_API_KEY) list.push({
    name: "openrouter",
    run: () => callOpenAiCompatible("https://openrouter.ai/api/v1/chat/completions", env.OPENROUTER_API_KEY,
      shared || cleanText(env.OPENROUTER_MODEL, 80) || "openrouter/auto", prompt,
      { "HTTP-Referer": "https://pri-anianime.vercel.app", "X-Title": "PRI-ANIME" }),
  });
  if (env.OPENAI_API_KEY) list.push({
    name: "openai",
    run: () => callOpenAiCompatible("https://api.openai.com/v1/chat/completions", env.OPENAI_API_KEY,
      shared || cleanText(env.OPENAI_MODEL, 80) || "gpt-4o-mini", prompt),
  });
  return list;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, { ok: false, error: "Method not allowed. Use POST." });
  }

  const body = readBody(req);
  const title = cleanText(body.title, 160);
  const synopsis = cleanText(body.synopsis, 6000);
  const genres = cleanText(Array.isArray(body.genres) ? body.genres.join(", ") : body.genres, 240);
  const requestedLanguage = String(body.language || "").trim();
  const language = AI_LANGUAGES.includes(requestedLanguage) ? requestedLanguage : "English";

  if (!title || !synopsis) {
    return send(res, 400, { ok: false, error: "A title and synopsis are required for a PRI AI explanation." });
  }

  const providers = configuredProviders(buildPrompt({ title, synopsis, genres, language }));
  if (!providers.length) {
    return send(res, 503, {
      ok: false,
      code: "AI_NOT_CONFIGURED",
      error: "PRI AI is not configured yet. Add GEMINI_API_KEY (free at aistudio.google.com/apikey) or GROQ_API_KEY / OPENROUTER_API_KEY / OPENAI_API_KEY in Vercel Environment Variables, then redeploy.",
    });
  }

  let lastError = null;
  for (const provider of providers) {
    try {
      const explanation = await provider.run();
      return send(res, 200, { ok: true, explanation, provider: provider.name, language });
    } catch (error) {
      lastError = error?.name === "TimeoutError" ? new Error("The AI provider timed out. Try again.") : error;
    }
  }

  return send(res, 502, {
    ok: false,
    error: cleanText(lastError?.message, 240) || "PRI AI is unavailable right now. Try again in a moment.",
  });
}
