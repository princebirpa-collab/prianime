// /api/anime-logo?title=One+Piece&jp=...
// Server-side TMDB proxy for stylised anime title artwork.
// Uses Vercel env TMDB_API_READ_ACCESS_TOKEN (preferred) or TMDB_API_KEY.
// No TMDB secret is required in the frontend.

const TMDB = "https://api.themoviedb.org/3/";
const IMG = "https://image.tmdb.org/t/p/";
const CACHE_TTL = 24 * 60 * 60 * 1000;
const DEADLINE_MS = 7000;
const cache = new Map();

function send(res, status, payload, cacheSeconds = 0) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheSeconds > 0 ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=86400` : "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

function tmdbAuth() {
  const token = process.env.TMDB_API_READ_ACCESS_TOKEN;
  const key = process.env.TMDB_API_KEY;
  if (!token && !key) return null;
  return token
    ? { headers: { Accept: "application/json", Authorization: "Bearer " + token }, key: null }
    : { headers: { Accept: "application/json" }, key };
}

async function tmdbJson(path, params, auth) {
  const url = new URL(TMDB + path);
  for (const [name, value] of Object.entries(params || {})) {
    if (value != null) url.searchParams.set(name, String(value));
  }
  if (auth.key) url.searchParams.set("api_key", auth.key);
  const response = await fetch(url.toString(), {
    headers: auth.headers,
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) throw new Error("TMDB returned " + response.status);
  return response.json();
}

function titleVariants(title, jp, alt) {
  const clean = (s) => String(s || "")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
  const base = clean(title);
  const stripSeason = base
    .replace(/\b(Season|Part|Cour)\s*\d+\b/gi, "")
    .replace(/\s+(II|III|IV|V|VI|VII|VIII|IX|X)$/g, "")
    .replace(/\s+\d+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const beforeColon = (s) => s.replace(/\s*[:\-–]\s*.*$/g, "").trim();
  return [...new Set([base, stripSeason, beforeColon(stripSeason), beforeColon(base), clean(alt), clean(jp)].filter(Boolean))].slice(0, 6);
}

function pickBestLogo(logos) {
  const ok = Array.isArray(logos) ? logos.filter((l) => l && l.file_path) : [];
  const isSvg = (l) => /\.svg$/i.test(l.file_path || "");
  const isPng = (l) => /\.png$/i.test(l.file_path || "");
  const pick =
    ok.find((l) => l.iso_639_1 === "en" && isPng(l)) ||
    ok.find(isPng) ||
    ok.find((l) => l.iso_639_1 === "en") ||
    ok[0];
  if (!pick) return null;
  return isSvg(pick) ? `${IMG}original${pick.file_path}` : `${IMG}w500${pick.file_path}`;
}

async function findLogo(query, auth, deadline) {
  const search = await tmdbJson("search/multi", {
    query, include_adult: "false", language: "en-US", page: 1,
  }, auth);
  const results = (search?.results || []).filter((r) => r && (r.media_type === "tv" || r.media_type === "movie"));
  const isJp = (r) => r.original_language === "ja" || (Array.isArray(r.origin_country) && r.origin_country.includes("JP"));
  const ordered = [...results.filter(isJp), ...results.filter((r) => !isJp(r))].slice(0, 3);
  for (const r of ordered) {
    if (Date.now() > deadline) return null;
    try {
      const images = await tmdbJson(`${r.media_type}/${r.id}/images`, {
        include_image_language: "en,ja,null",
      }, auth);
      const logo = pickBestLogo(images?.logos);
      if (logo) return logo;
    } catch {
      // Try the next result.
    }
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { logo: null, error: "Method not allowed" });
  }

  const title = String(req.query?.title || "").trim().slice(0, 160);
  const jp = String(req.query?.jp || "").trim().slice(0, 160);
  const alt = String(req.query?.alt || "").trim().slice(0, 160);
  if (!title) return send(res, 400, { logo: null, error: "title is required" });

  const auth = tmdbAuth();
  if (!auth) return send(res, 200, { logo: null, configured: false });

  const variants = titleVariants(title, jp, alt);
  const cacheKey = variants.join("|").toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    return send(res, 200, { logo: hit.logo, cached: true }, hit.logo ? 86400 : 1800);
  }

  const deadline = Date.now() + DEADLINE_MS;
  let logo = null;
  for (const query of variants) {
    if (Date.now() > deadline) break;
    try {
      logo = await findLogo(query, auth, deadline);
      if (logo) break;
    } catch {
      // Try the next title variant.
    }
  }

  if (cache.size > 500) cache.clear();
  cache.set(cacheKey, { at: Date.now(), logo });
  return send(res, 200, { logo }, logo ? 86400 : 1800);
}
