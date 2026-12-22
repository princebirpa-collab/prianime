const ANILIST_GRAPHQL = "https://graphql.anilist.co";

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Allow", "GET, POST, OPTIONS");
  res.end(JSON.stringify(payload));
}

function parseVariables(value) {
  if (!value) return {};
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export default async function handler(req, res) {
  res.setHeader("Allow", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return send(res, 405, { errors: [{ message: "Method not allowed. Use GET or POST." }] });
  }

  const query = typeof req.body?.query === "string"
    ? req.body.query
    : typeof req.query?.query === "string" ? req.query.query : "";
  const variables = parseVariables(req.body?.variables ?? req.query?.variables);
  if (!query || query.length > 50000) {
    return send(res, 400, { errors: [{ message: "A valid GraphQL query is required." }] });
  }

  try {
    const requestBody = JSON.stringify({ query, variables });
    let upstream = await fetch(ANILIST_GRAPHQL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "PRI-ANIME/1.0 (anime catalog)" },
      body: requestBody,
      signal: AbortSignal.timeout(10000),
    });

    // Some network/proxy paths reject POST with 405. Retry the same GraphQL
    // operation as a standards-compliant GET before surfacing an HTTP error.
    if (upstream.status === 405) {
      const url = new URL(ANILIST_GRAPHQL);
      url.searchParams.set("query", query);
      if (Object.keys(variables).length) url.searchParams.set("variables", JSON.stringify(variables));
      upstream = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": "PRI-ANIME/1.0 (anime catalog)" },
        signal: AbortSignal.timeout(10000),
      });
    }

    const raw = await upstream.text();
    let payload;
    try { payload = JSON.parse(raw); }
    catch { return send(res, 502, { errors: [{ message: "AniList upstream returned malformed JSON." }] }); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload) || (!payload.data && !payload.errors)) {
      return send(res, 502, { errors: [{ message: "AniList upstream returned an invalid GraphQL payload." }] });
    }
    if (!upstream.ok) {
      return send(res, upstream.status, payload.errors ? payload : { errors: [{ message: `AniList upstream returned HTTP ${upstream.status}.` }] });
    }
    return send(res, 200, payload);
  } catch (error) {
    const status = error?.name === "TimeoutError" ? 504 : 502;
    return send(res, status, { errors: [{ message: status === 504 ? "AniList request timed out." : "Could not reach AniList." }] });
  }
}
