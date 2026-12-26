import handler from "../api-handlers/anilist.js";

export default async function anilistApi(req, res) {
  try {
    return await handler(req, res);
  } catch (error) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.end(JSON.stringify({ errors: [{ message: "AniList proxy failed safely.", detail: error?.message || "Unknown runtime error" }] }));
  }
}
