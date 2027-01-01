import handler from "../api-handlers/tv-season.js";

export default async function tvSeasonRoute(req, res) {
  return handler(req, res);
}
