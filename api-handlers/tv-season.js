// /api/tv-season?id=1399            -> { id, title, overview, poster, totalEpisodes, seasons: [...] }
// /api/tv-season?id=1399&season=1   -> { id, season, name, overview, poster, airDate, episodes: [...] }
// Server-side TMDB proxy that powers the Zane-style episode listing
// (Episode n - Title, still thumbnails, season picker, progress).
// Uses Vercel env TMDB_API_READ_ACCESS_TOKEN (preferred) or TMDB_API_KEY.
// No TMDB secret is ever sent to the browser.

const TMDB = "https://api.themoviedb.org/3/";
const IMG = "https://image.tmdb.org/t/p/";
const CACHE_TTL = 60 * 60 * 1000;
const CACHE_MAX = 250;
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
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("TMDB returned " + response.status);
  return response.json();
}

function remember(key, payload) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { expires: Date.now() + CACHE_TTL, payload });
}

function normalizeSeason(data, season) {
  const today = new Date().toISOString().slice(0, 10);
  const episodes = (Array.isArray(data?.episodes) ? data.episodes : [])
    .map((ep) => ({
      number: Number(ep.episode_number) || 0,
      title: String(ep.name || "").trim() || `Episode ${Number(ep.episode_number) || 1}`,
      overview: String(ep.overview || ""),
      still: ep.still_path ? `${IMG}w300${ep.still_path}` : null,
      airDate: ep.air_date || null,
      runtime: Number(ep.runtime) || null,
      rating: Number(ep.vote_average) || 0,
    }))
    // Include only episodes with a confirmed air date that has already passed.
    .filter((ep) => ep.number > 0 && /^\\d{4}-\\d{2}-\\d{2}$/.test(ep.airDate || "") && ep.airDate <= today)
    .sort((a, b) => a.number - b.number);

  return {
    season: Number(data?.season_number ?? season) || season,
    name: String(data?.name || "").trim() || `Season ${season}`,
    overview: String(data?.overview || ""),
    poster: data?.poster_path ? `${IMG}w500${data.poster_path}` : null,
    airDate: data?.air_date || null,
    episodes,
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed" });
  }

  const id = String(req.query?.id || "").trim();
  if (!/^[1-9]\d{0,11}$/.test(id)) {
    return send(res, 400, { error: "A valid TMDB TV ID is required." });
  }

  const seasonParam = req.query?.season;
  const hasSeason = seasonParam != null && String(seasonParam).trim() !== "";
  const season = hasSeason ? Number(seasonParam) : null;
  if (hasSeason && (!Number.isInteger(season) || season < 0 || season > 200)) {
    return send(res, 400, { error: "A valid season number is required." });
  }

  const auth = tmdbAuth();
  if (!auth) {
    return send(res, 503, {
      error: "TMDB credentials are not configured. Add TMDB_API_READ_ACCESS_TOKEN (recommended) or TMDB_API_KEY to the Vercel Production environment, then redeploy.",
      code: "TMDB_CREDENTIALS_MISSING",
    });
  }

  const key = `${id}:${hasSeason ? season : "meta"}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) {
    return send(res, 200, hit.payload, hasSeason ? 3600 : 86400);
  }

  try {
    if (hasSeason) {
      const data = await tmdbJson(`tv/${encodeURIComponent(id)}/season/${season}`, {}, auth);
      const payload = { id, ...normalizeSeason(data, season) };
      remember(key, payload);
      return send(res, 200, payload, 3600);
    }

    const data = await tmdbJson(`tv/${encodeURIComponent(id)}`, {}, auth);
    const seasons = (Array.isArray(data?.seasons) ? data.seasons : [])
      .map((item) => ({
        season: Number(item?.season_number),
        name: String(item?.name || "").trim() || `Season ${Number(item?.season_number)}`,
        episodeCount: Number(item?.episode_count) || 0,
        poster: item?.poster_path ? `${IMG}w342${item.poster_path}` : null,
        airDate: item?.air_date || null,
      }))
      .filter((item) => Number.isInteger(item.season) && item.season >= 1 && item.season <= 200)
      .sort((a, b) => a.season - b.season);

    const payload = {
      id: String(data?.id ?? id),
      title: String(data?.name || "Untitled"),
      overview: String(data?.overview || ""),
      poster: data?.poster_path ? `${IMG}w500${data.poster_path}` : null,
      totalEpisodes: Number(data?.number_of_episodes) || 0,
      seasons,
    };
    remember(key, payload);
    return send(res, 200, payload, 86400);
  } catch (error) {
    const timeout = error?.name === "TimeoutError" || error?.name === "AbortError";
    return send(res, timeout ? 504 : 502, {
      error: timeout ? "TMDB timed out while loading episodes." : "Episode data is temporarily unavailable. Please retry.",
    });
  }
}