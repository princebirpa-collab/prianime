function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed" });
  }
  return send(res, 200, {
    status: "ok",
    service: "PRI-ANI-ANIME API",
    deployment: process.env.VERCEL_GIT_COMMIT_SHA || "unknown",
    checkedAt: new Date().toISOString()
  });
}