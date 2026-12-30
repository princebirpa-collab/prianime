/**
 * PRIANIME x Spotlight source
 *
 * Zane ke home spotlight ki tarah: data automatically AniList se aata hai,
 * koi manual "featured" list nahi. Yahan 2 raste hain:
 *
 *   1) Supabase Edge Function `anilist` (recommended, agar .env me
 *      VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY hain) -> anilistClient.js
 *   2) Direct AniList GraphQL (graphql.anilist.co, CORS enabled) — fallback,
 *      taaki bina Supabase env ke bhi hero turant load ho jaye.
 *
 * Title logo (optional): TMDB se PNG logo (Zane bhi TMDB images se titleLogo
 * nikalta hai). .env me VITE_TMDB_API_KEY ho to hi logos aayenge; warna
 * component styled serif title dikhata hai (last word italic accent me).
 * Logos sessionStorage me cache hote hain: `pa-spotlight-logos-v1`.
 */

import { useCallback, useEffect, useState } from "react";
import { anilist } from "@/lib/anilistClient";

const LIST_CACHE_KEY = "pa-spotlight-list-v1";
const LIST_TTL = 10 * 60 * 1000; // 10 min
const MAX_ITEMS = 17;

const LOGO_CACHE_KEY = "pa-spotlight-logos-v1";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const TMDB_KEY = import.meta.env.VITE_TMDB_API_KEY || "";

// ---------------------------------------------------------------------------
// Session storage helpers
// ---------------------------------------------------------------------------

function readSession(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSession(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full / private mode — ignore */
  }
}

// ---------------------------------------------------------------------------
// AniList direct fallback
// ---------------------------------------------------------------------------

const FIELDS = `
  id
  title { romaji english native }
  coverImage { extraLarge large }
  bannerImage
  description(asHtml: false)
  episodes
  duration
  status
  format
  season
  seasonYear
  genres
  averageScore
`;

const HOME_QUERY = `
query ($season: MediaSeason, $seasonYear: Int) {
  trending: Page(page: 1, perPage: 12) {
    media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${FIELDS} }
  }
  popular: Page(page: 1, perPage: 12) {
    media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${FIELDS} }
  }
  topRated: Page(page: 1, perPage: 12) {
    media(type: ANIME, sort: SCORE_DESC, isAdult: false) { ${FIELDS} }
  }
  season: Page(page: 1, perPage: 12) {
    media(type: ANIME, season: $season, seasonYear: $seasonYear, sort: POPULARITY_DESC, isAdult: false) { ${FIELDS} }
  }
}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function directAnilistHome(season, seasonYear) {
  let lastError = new Error("AniList request failed");
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: HOME_QUERY, variables: { season, seasonYear } }),
        signal: controller.signal,
      });
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`AniList HTTP ${res.status}`);
        await sleep(600 * (attempt + 1));
        continue;
      }
      if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
      const payload = await res.json();
      if (payload?.errors?.length && !payload?.data) {
        throw new Error(payload.errors[0]?.message || "AniList GraphQL error");
      }
      const data = payload.data || {};
      return {
        trending: data.trending?.media ?? [],
        popular: data.popular?.media ?? [],
        topRated: data.topRated?.media ?? [],
        spotlights: (data.trending?.media ?? []).slice(0, 8),
        season: data.season?.media ?? [],
      };
    } catch (err) {
      lastError = err;
      if (attempt === 0) await sleep(400);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("AniList request failed");
}

// ---------------------------------------------------------------------------
// Normalize + merge (Zane-style: ek hi list, dedupe, 17 tak)
// ---------------------------------------------------------------------------

function currentSeason(date = new Date()) {
  const m = date.getMonth(); // 0..11
  const year = date.getFullYear();
  if (m <= 2) return { season: "WINTER", year };
  if (m <= 5) return { season: "SPRING", year };
  if (m <= 8) return { season: "SUMMER", year };
  return { season: "FALL", year };
}

function cleanDescription(html) {
  return String(html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/\s+/g, " ")
    .trim();
}

function titleKey(title) {
  return String(title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function toSpotlight(media, source = "") {
  if (!media?.id) return null;
  const title =
    media.title?.english || media.title?.romaji || media.title?.userPreferred || media.title?.native || "Untitled";
  const poster = media.coverImage?.extraLarge || media.coverImage?.large || media.coverImage?.medium || "";
  const banner = media.bannerImage || "";
  if (!poster && !banner) return null;
  return {
    id: Number(media.id),
    source,
    title,
    japaneseTitle: media.title?.native || "",
    poster: poster || banner,
    banner: banner || poster,
    hasBanner: Boolean(banner),
    description: cleanDescription(media.description),
    titleLogo: null,
    meta: {
      format: media.format || "TV",
      season: media.season || null,
      seasonYear: media.seasonYear || media.startDate?.year || null,
      status: media.status || null,
      episodes: media.episodes ?? null,
      duration: media.duration ?? null,
      genres: Array.isArray(media.genres) ? media.genres : [],
      score: media.averageScore ?? media.meanScore ?? null,
    },
  };
}

/**
 * Zane ka order: top-10-today -> classics -> current season -> spotlights ->
 * trending -> popular ... -> max 17. PRIANIME me top-10/classics endpoint nahi
 * hai, isliye: spotlights (trending top 8) -> current season -> trending ->
 * popular -> topRated. Har item ek hi baar (id + title dedupe).
 */
export function buildSpotlights(buckets = [], limit = MAX_ITEMS) {
  const seenIds = new Set();
  const seenTitles = new Set();
  const withBanner = [];
  const withoutBanner = [];

  for (const { items, source } of buckets) {
    for (const media of items || []) {
      const item = toSpotlight(media, source);
      if (!item) continue;
      const key = titleKey(item.title);
      if (seenIds.has(item.id) || (key && seenTitles.has(key))) continue;
      seenIds.add(item.id);
      if (key) seenTitles.add(key);
      (item.hasBanner ? withBanner : withoutBanner).push(item);
    }
  }

  // Hero ko wide banner chahiye; agar 5 se kam bache to poster-wale items se fill karo.
  const result = withBanner.slice(0, limit);
  if (result.length < 5) {
    for (const item of withoutBanner) {
      if (result.length >= Math.min(5, limit)) break;
      result.push(item);
    }
  }
  return result.map(({ hasBanner, ...rest }) => rest);
}

// ---------------------------------------------------------------------------
// Fetch (session cached + inflight dedupe + stale fallback)
// ---------------------------------------------------------------------------

let inflight = null;

async function fetchSpotlights(limit) {
  const { season, year } = currentSeason();
  let homeData;
  let seasonItems = [];

  if (HAS_SUPABASE) {
    const [homeRes, seasonRes] = await Promise.allSettled([
      anilist.home(),
      anilist.season(season, year, 1, 12),
    ]);
    if (homeRes.status !== "fulfilled") throw homeRes.reason;
    homeData = homeRes.value || {};
    if (seasonRes.status === "fulfilled") seasonItems = seasonRes.value?.results ?? [];
  } else {
    homeData = await directAnilistHome(season, year);
    seasonItems = homeData.season ?? [];
  }

  const items = buildSpotlights(
    [
      { items: homeData.spotlights ?? [], source: "spotlights" },
      { items: seasonItems, source: "season" },
      { items: homeData.trending ?? [], source: "trending" },
      { items: homeData.popular ?? [], source: "popular" },
      { items: homeData.topRated ?? [], source: "topRated" },
    ],
    limit
  );

  if (!items.length) throw new Error("No spotlight anime found");
  return items;
}

export async function getSpotlights({ limit = MAX_ITEMS, force = false } = {}) {
  const cached = readSession(LIST_CACHE_KEY);
  const fresh = cached && Array.isArray(cached.items) && Date.now() - cached.at < LIST_TTL;
  if (!force && fresh) return cached.items.slice(0, limit);

  if (!inflight || force) {
    inflight = fetchSpotlights(MAX_ITEMS)
      .then((items) => {
        writeSession(LIST_CACHE_KEY, { at: Date.now(), items });
        return items;
      })
      .catch((err) => {
        // Upstream fail + stale cache -> stale hi dikhao (error screen se behtar)
        if (cached && Array.isArray(cached.items) && cached.items.length) return cached.items;
        throw err;
      })
      .finally(() => {
        inflight = null;
      });
  }

  const items = await inflight;
  return items.slice(0, limit);
}

/** React hook: { items, loading, error, retry } */
export function useSpotlights({ limit = MAX_ITEMS, enabled = true } = {}) {
  const [state, setState] = useState({ items: [], loading: enabled, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState({ items: [], loading: false, error: null });
      return undefined;
    }
    let alive = true;
    setState((prev) => ({ ...prev, loading: prev.items.length === 0, error: null }));
    getSpotlights({ limit, force: nonce > 0 })
      .then((items) => {
        if (alive) setState({ items, loading: false, error: null });
      })
      .catch((err) => {
        if (alive) setState({ items: [], loading: false, error: err instanceof Error ? err : new Error(String(err)) });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit, enabled, nonce]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, retry };
}

// ---------------------------------------------------------------------------
// Optional: title logo via TMDB (PNG logo -> image.tmdb.org/t/p/w500...)
// ---------------------------------------------------------------------------

function readLogoCache() {
  const val = readSession(LOGO_CACHE_KEY);
  return val && typeof val === "object" ? val : {};
}

function writeLogoCache(id, url) {
  const cache = readLogoCache();
  cache[id] = url ?? null;
  writeSession(LOGO_CACHE_KEY, cache);
}

function titleVariants(title, japaneseTitle) {
  const base = String(title || "")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"');
  const stripSeason = base
    .replace(/\b(Season|Part|Cour)\s*\d+\b/gi, "")
    .replace(/\s+(II|III|IV|V|VI|VII|VIII|IX|X)$/g, "")
    .replace(/\s+\d+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const beforeColon = (s) => s.replace(/\s*[:\-–]\s*.*$/g, "").trim();
  return [...new Set([base, stripSeason, beforeColon(stripSeason), beforeColon(base), japaneseTitle || ""].filter(Boolean))];
}

export async function resolveTitleLogo(item) {
  if (!TMDB_KEY || !item) return null;
  const key = encodeURIComponent(TMDB_KEY);

  for (const query of titleVariants(item.title, item.japaneseTitle)) {
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/search/multi?api_key=${key}&query=${encodeURIComponent(query)}&include_adult=false&language=en-US&page=1`
      );
      if (!res.ok) continue;
      const json = await res.json();
      const results = (json?.results || []).filter((r) => r.media_type === "tv" || r.media_type === "movie");
      const isJp = (r) => r.original_language === "ja" || (Array.isArray(r.origin_country) && r.origin_country.includes("JP"));
      const ordered = [...results.filter(isJp), ...results.filter((r) => !isJp(r))].slice(0, 3);

      for (const r of ordered) {
        const imagesRes = await fetch(
          `https://api.themoviedb.org/3/${r.media_type}/${r.id}/images?api_key=${key}&include_image_language=en,ja,null`
        );
        if (!imagesRes.ok) continue;
        const images = await imagesRes.json();
        const logos = images?.logos || [];
        if (!logos.length) continue;
        const pick =
          logos.find((l) => l.iso_639_1 === "en" && /\.png$/i.test(l.file_path || "")) ||
          logos.find((l) => /\.png$/i.test(l.file_path || "")) ||
          logos.find((l) => l.iso_639_1 === "en") ||
          logos[0];
        if (pick?.file_path) return `https://image.tmdb.org/t/p/w500${pick.file_path}`;
      }
    } catch {
      /* try next variant */
    }
  }
  return null;
}

function initialLogo(item) {
  if (!item) return null;
  if (item.titleLogo) return item.titleLogo;
  const cache = readLogoCache();
  if (Object.prototype.hasOwnProperty.call(cache, item.id)) return cache[item.id];
  return TMDB_KEY ? undefined : null;
}

/**
 * Returns:
 *   string    -> logo URL mil gaya
 *   null      -> logo nahi hai (styled title dikhao)
 *   undefined -> abhi resolve ho raha hai (styled title dikhao, phir swap)
 */
export function useTitleLogo(item) {
  const [logo, setLogo] = useState(() => initialLogo(item));
  const id = item?.id;

  useEffect(() => {
    if (!item) {
      setLogo(null);
      return undefined;
    }
    if (item.titleLogo) {
      setLogo(item.titleLogo);
      return undefined;
    }
    const cache = readLogoCache();
    if (Object.prototype.hasOwnProperty.call(cache, item.id)) {
      setLogo(cache[item.id]);
      return undefined;
    }
    if (!TMDB_KEY) {
      setLogo(null);
      return undefined;
    }
    let alive = true;
    setLogo(undefined);
    resolveTitleLogo(item).then((url) => {
      writeLogoCache(item.id, url);
      if (alive) setLogo(url);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return logo;
}

export default getSpotlights;