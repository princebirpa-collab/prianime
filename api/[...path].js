import anidb from "../api-handlers/anidb.js";
import anikoto from "../api-handlers/anikoto.js";
import anilist from "../api-handlers/anilist.js";
import animeLogo from "../api-handlers/anime-logo.js";
import animeSearch from "../api-handlers/anime-search.js";
import catalogDetail from "../api-handlers/catalog-detail.js";
import catalogFeed from "../api-handlers/catalog-feed.js";
import catalogRatings from "../api-handlers/catalog-ratings.js";
import health from "../api-handlers/health.js";
import malSearch from "../api-handlers/mal-search.js";
import reelAnalyzer from "../api-handlers/reel-analyzer.js";
import referenceMetadata from "../api-handlers/reference-metadata.js";
import streamToken from "../api-handlers/stream-token.js";
import tvSeason from "../api-handlers/tv-season.js";
import videoProvider from "../api-handlers/video-provider.js";

const routes = {
  anidb, anikoto, anilist, "anime-logo": animeLogo, "anime-search": animeSearch,
  "catalog-detail": catalogDetail, "catalog-feed": catalogFeed,
  "catalog-ratings": catalogRatings, health, "mal-search": malSearch,
  "reel-analyzer": reelAnalyzer, "reference-metadata": referenceMetadata,
  "stream-token": streamToken, "tv-season": tvSeason, "video-provider": videoProvider
};

export default async function handler(req, res) {
  const path = Array.isArray(req.query?.path) ? req.query.path.join("/") : String(req.query?.path || "");
  const route = routes[path];
  if (!route) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "API route not found" }));
  }
  return route(req, res);
}