// Explicit function export helps Vercel's Node.js function analyzer bundle the handler.
import catalogFeedHandler from "../api-handlers/catalog-feed.js";

export default function handler(req, res) {
  return catalogFeedHandler(req, res);
}
