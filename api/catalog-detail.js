function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed" });
  }
  const source = String(req.query?.source || "");
  const id = String(req.query?.id || "").trim();
  if (!["mal", "kitsu"].includes(source) || !/^\d{1,12}$/.test(id)) {
    return send(res, 400, { error: "A valid backup catalogue source and ID are required." });
  }

  const url = source === "mal"
    ? "https://api.jikan.moe/v4/anime/" + encodeURIComponent(id) + "/full"
    : "https://kitsu.io/api/edge/anime/" + encodeURIComponent(id);

  try {
    const response = await fetch(url, {
      headers: { Accept: source === "kitsu" ? "application/vnd.api+json" : "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 429) {
      return send(res, 429, { error: "The backup catalogue is rate-limiting detail requests. Please retry shortly." });
    }
    if (!response.ok) {
      return send(res, response.status >= 500 ? 502 : response.status, {
        error: "The backup catalogue could not load this title detail.",
        source,
        upstreamStatus: response.status,
      });
    }
    const payload = await response.json();
    const data = source === "kitsu" ? payload?.data : payload?.data;
    if (!data || (source === "kitsu" && !data.attributes) || (source === "mal" && !data.mal_id)) {
      return send(res, 502, { error: "The backup catalogue returned an invalid detail response.", source });
    }
    return send(res, 200, { source, data });
  } catch (error) {
    return send(res, 502, {
      error: error?.name === "TimeoutError"
        ? "The backup catalogue detail request timed out. Please retry."
        : "The backup catalogue detail is temporarily unavailable. Please retry.",
      source,
    });
  }
}
