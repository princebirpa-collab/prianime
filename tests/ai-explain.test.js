import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/ai-explain.js";

function makeResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: "",
    setHeader(name, value) { this.headers[name] = value; },
    end(value) { this.body = value; },
  };
}

function makeRequest(method, body = {}) {
  return { method, body };
}

test("AI explain rejects methods other than POST", async () => {
  const res = makeResponse();
  await handler(makeRequest("GET"), res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "POST");
});

test("AI explain requires a title and synopsis", async () => {
  const res = makeResponse();
  await handler(makeRequest("POST", { title: "Test anime" }), res);
  assert.equal(res.statusCode, 400);
  assert.match(JSON.parse(res.body).error, /title and synopsis/i);
});

test("AI explain reports a clear configuration error when no provider key exists", async (t) => {
  const previous = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  };
  for (const key of Object.keys(previous)) delete process.env[key];
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const res = makeResponse();
  await handler(makeRequest("POST", { title: "Test anime", synopsis: "A story." }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(JSON.parse(res.body).code, "AI_NOT_CONFIGURED");
});

test("AI explain returns the configured Gemini explanation", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: "A short explanation." }] } }],
    }),
  });
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  const res = makeResponse();
  await handler(makeRequest("POST", {
    title: "Test anime",
    synopsis: "A story about a young hero.",
    genres: ["Action", "Fantasy"].join(", "),
    language: "Hindi",
  }), res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), {
    ok: true,
    explanation: "A short explanation.",
    provider: "gemini",
    language: "Hindi",
  });
});
