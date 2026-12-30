import apiRouter from "../../api/[...path].js";

/**
 * Netlify adapter for the existing Vercel-style /api route handlers.
 * Keeps the shared API logic on Netlify without duplicating providers.
 */
export async function handler(event) {
  const params = event.queryStringParameters || {};
  const routePath = String(params.path || "").replace(/^\/+|\/+$/g, "");
  const query = { ...params, path: routePath ? routePath.split("/") : [] };

  let body = event.body || "";
  if (event.isBase64Encoded && body) body = Buffer.from(body, "base64").toString("utf8");
  if (body) {
    try { body = JSON.parse(body); } catch { /* route handler validates raw input */ }
  }

  const req = {
    method: event.httpMethod || "GET",
    query,
    body: body && typeof body === "object" ? body : {},
    headers: event.headers || {},
  };

  const headers = {};
  let responseBody = "";
  const res = {
    statusCode: 200,
    setHeader(name, value) { headers[String(name).toLowerCase()] = String(value); },
    end(value = "") { responseBody = value == null ? "" : String(value); },
  };

  try {
    await apiRouter(req, res);
    return {
      statusCode: res.statusCode || 200,
      headers: { "content-type": "application/json; charset=utf-8", ...headers },
      body: responseBody,
    };
  } catch (error) {
    return {
      statusCode: 502,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      body: JSON.stringify({ error: "API route failed safely", detail: error?.message || "Unknown error" }),
    };
  }
}
