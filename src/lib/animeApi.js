import { base44 } from "@/api/base44Client";
import { searchVariants, scoreTitleMatch, withRetries } from "@/lib/searchUtils";

const DIRECT_URL = "/api/anilist";
const TTL = 5 * 60 * 1000;
const SERVER_KEY = "pri:anilist:server-mode";
const CATALOG_MODE_KEY = "pri-anime:catalog-source-mode";
const cache = new Map();

const CORE = `id title { romaji english native } synonyms coverImage { extraLarge large color } bannerImage description(asHtml: false) genres averageScore meanScore popularity episodes duration status format season seasonYear startDate { year month day } endDate { year month day } studios(isMain: true) { nodes { name } } trailer { id site } nextAiringEpisode { episode timeUntilAiring }`;

const LIST_QUERY = `query ($page: Int, $perPage: Int, $search: String, $genre: String, $season: MediaSeason, $seasonYear: Int, $sort: [MediaSort]) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { total currentPage lastPage hasNextPage }
    media(type: ANIME, isAdult: false, search: $search, genre: $genre, season: $season, seasonYear: $seasonYear, sort: $sort) { ${CORE} }
  }
}`;

const DETAIL_QUERY = `query ($id: Int) {
  Media(id: $id, type: ANIME) {
    ${CORE}
    airingSchedule(notYetAired: false, perPage: 100) { nodes { episode airingAt timeUntilAiring } }
    duration
    source
    characters(sort: [ROLE, RELEVANCE], perPage: 8) { nodes { id name { full } image { large } } }
    relations { edges { relationType node { id type title { romaji english } coverImage { large } } } }
    recommendations(perPage: 8, sort: RATING_DESC) { nodes { mediaRecommendation { id title { romaji english } coverImage { large extraLarge } averageScore } } }
  }
}`;

export function currentSeason(date = new Date()) {
  const month = date.getUTCMonth();
  const season = month < 3 ? "WINTER" : month < 6 ? "SPRING" : month < 9 ? "SUMMER" : "FALL";
  return { season, year: date.getUTCFullYear() };
}

export function normalize(media) {
  if (!media) return null;
  return {
    id: media.id,
    source: "anilist",
    display: media.title?.english || media.title?.romaji || "Untitled",
    titleRomaji: media.title?.romaji || "",
    titleNative: media.title?.native || "",
    titleAliases: Array.isArray(media.synonyms) ? media.synonyms : [],
    cover: media.coverImage?.extraLarge || media.coverImage?.large || "",
    accent: media.coverImage?.color || "",
    banner: media.bannerImage || media.coverImage?.extraLarge || "",
    description: (media.description || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""),
    genres: media.genres || [],
    score: media.averageScore ?? null,
    popularity: media.popularity ?? 0,
    episodes: media.episodes ?? null,
    duration: media.duration ?? null,
    status: media.status || "",
    format: media.format || "",
    season: media.season || "",
    seasonYear: media.seasonYear ?? null,
    startDate: media.startDate || null,
    endDate: media.endDate || null,
    airingSchedule: (media.airingSchedule?.nodes || []).map((entry) => ({ episode: entry.episode, airingAt: entry.airingAt, timeUntilAiring: entry.timeUntilAiring })),
    studios: (media.studios?.nodes || []).map((node) => node.name),
    trailer: media.trailer || null,
    nextEpisode: media.nextAiringEpisode || null,
    characters: (media.characters?.nodes || []).map((node) => ({
      id: node.id,
      name: node.name?.full || "",
      image: node.image?.large || "",
    })),
    relations: (media.relations?.edges || [])
      .filter((edge) => edge.node?.type === "ANIME")
      .slice(0, 8)
      .map((edge) => normalize({ ...edge.node, description: "" })),
    recommendations: (media.recommendations?.nodes || [])
      .map((node) => node.mediaRecommendation)
      .filter(Boolean)
      .map((item) => normalize(item)),
  };
}

async function fetchGraphQL(query, variables) {
  const request = {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(5000),
  };
  let response = await fetch(DIRECT_URL, request);

  // Some hosts serve the SPA but do not provide Vercel-style /api functions.
  // If the local AniList proxy route is missing (404), retry public catalogue
  // queries directly against AniList. Keep the proxy preferred on Vercel.
  if (response.status === 404 && DIRECT_URL.startsWith("/")) {
    response = await fetch("https://graphql.anilist.co", request);
  }
  // HTTP errors and GraphQL errors are classified separately, and every
  // failure carries whether it is safe to retry.
  if (response.status === 429) {
    const error = new Error("AniList is temporarily limiting requests. Try again shortly.");
    error.status = 429;
    error.retryable = true;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(`AniList responded ${response.status}.`);
    error.status = response.status;
    error.retryable = response.status >= 500;
    throw error;
  }
  let payload;
  try {
    const raw = await response.text();
    payload = JSON.parse(raw);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Invalid JSON shape");
  } catch {
    // A 200 may still be an HTML interstitial or malformed proxy response.
    const error = new Error("AniList proxy returned invalid JSON. Retrying with backup catalogue.");
    error.retryable = true;
    throw error;
  }
  if (payload.errors?.length) {
    const error = new Error(payload.errors[0].message || "AniList rejected the query.");
    error.status = 400;
    error.retryable = false;
    throw error;
  }
  if (!payload.data) {
    const error = new Error("AniList returned no data for this query.");
    error.retryable = true;
    throw error;
  }
  return payload.data;
}

// An HTTP success does not mean the query succeeded: validate the payload
// shape, retry transient failures with bounded backoff, and time out hung
// requests so they can never masquerade as an empty catalogue.
async function graphql(query, variables) {
  return withRetries(() => fetchGraphQL(query, variables));
}

function buildListVariables(body) {
  const action = body.action || "trending";
  const variables = {
    page: Math.min(Math.max(Number(body.page) || 1, 1), 1000),
    perPage: Math.min(Math.max(Number(body.perPage) || 20, 1), 50),
    search: null,
    // Preserve the Browse genre filter for popular/trending/top/seasonal
    // catalogue requests as well as the dedicated genre action.
    genre: body.genre || null,
    season: null,
    seasonYear: null,
    sort: ["POPULARITY_DESC"],
  };

  if (action === "trending") variables.sort = ["TRENDING_DESC"];
  else if (action === "top") variables.sort = ["SCORE_DESC"];
  else if (action === "seasonal") {
    const now = currentSeason();
    variables.season = (body.season || now.season).toUpperCase();
    variables.seasonYear = Number(body.year) || now.year;
    variables.sort = ["POPULARITY_DESC"];
  } else if (action === "genre") {
    variables.genre = body.genre || "Action";
    variables.sort = ["POPULARITY_DESC"];
  } else if (action === "search") {
    variables.search = (body.q || "").trim() || null;
    if (!variables.search) return null;
    // AniList's fuzzy search can bury the canonical franchise entry beyond
    // the default small page. Search up to its supported page size; the UI
    // still paginates subsequent pages normally.
    variables.perPage = 50;
    variables.sort = ["SEARCH_MATCH"];
    if (body.genre) variables.genre = body.genre;
  }

  return variables;
}


function dateParts(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}
function normalizeExternalMedia(raw, source) {
  if (!raw) return null;
  if (source === "mal") {
    const id = Number(raw.mal_id);
    if (!id) return null;
    const airingSchedule = (raw.episodes_list || []).filter((ep) => ep.aired).map((ep) => ({ episode: ep.mal_id, airingAt: Math.floor(new Date(ep.aired).getTime() / 1000), timeUntilAiring: 0 })).filter((ep) => Number.isFinite(ep.airingAt));
    return { id: "mal-" + id, source: "mal", display: raw.title_english || raw.title || "Untitled anime", titleRomaji: raw.title || "", titleNative: raw.title_japanese || "", titleAliases: raw.title_synonyms || [], cover: raw.images?.webp?.large_image_url || raw.images?.jpg?.large_image_url || "", banner: raw.images?.webp?.large_image_url || "", description: raw.synopsis || "", genres: (raw.genres || []).map((g) => g.name), score: raw.score ? Math.round(raw.score * 10) : null, popularity: raw.members || 0, episodes: raw.episodes || null, duration: null, status: raw.status || "", format: raw.type || "TV", season: "", seasonYear: raw.year || dateParts(raw.aired?.from)?.year || null, startDate: dateParts(raw.aired?.from), endDate: dateParts(raw.aired?.to), airingSchedule, studios: (raw.studios || []).map((s) => s.name), trailer: null, nextEpisode: null, characters: [], relations: [], recommendations: [] };
  }
  const attrs = raw.attributes || raw, id = String(raw.id || attrs.id || "");
  if (!id) return null;
  const titles = attrs.titles || { en: raw.title_english || raw.title, ja_jp: raw.title_japanese };
  const poster = attrs.posterImage || { large: raw.images?.webp?.large_image_url || raw.images?.jpg?.large_image_url };
  return { id: "kitsu-" + id, source: "kitsu", display: titles.en || attrs.canonicalTitle || titles.en_jp || "Untitled anime", titleRomaji: titles.en_jp || attrs.canonicalTitle || raw.title || "", titleNative: titles.ja_jp || raw.title_japanese || "", titleAliases: [...new Set([...Object.values(titles), ...(raw.title_synonyms || [])].filter(Boolean))], cover: poster.large || poster.original || poster.medium || "", banner: poster.large || poster.original || "", description: attrs.synopsis || attrs.description || raw.synopsis || "", genres: [], score: attrs.averageRating ? Math.round(Number(attrs.averageRating)) : null, popularity: Number(attrs.userCount) || 0, episodes: attrs.episodeCount || null, duration: attrs.episodeLength || null, status: attrs.status || "", format: attrs.showType || "TV", season: "", seasonYear: dateParts(attrs.startDate)?.year || null, startDate: dateParts(attrs.startDate), endDate: dateParts(attrs.endDate), airingSchedule: [], studios: [], trailer: null, nextEpisode: null, characters: [], relations: [], recommendations: [] };
}
async function searchAniDBTitleIndex(query) {
  try {
    const response = await fetch(`/api/anidb?request=search&q=${encodeURIComponent(query)}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return [];
    const payload = await response.json();
    const hits = Array.isArray(payload?.data) ? payload.data : [];
    return hits.map((hit) => normalizeExternalMedia(hit, "mal")).filter(Boolean)
      .map((item) => ({ item, score: titleSearchScore(item, query) }))
      .filter(({ score }) => score >= 50)
      .sort((a, b) => b.score - a.score)
      .map(({ item }) => item);
  } catch { return []; }
}

async function searchExternalCatalog(query) {
  try {
    const hits = await searchMalTitles(query);
    const source = hits.some((hit) => hit.kitsu_id) ? "kitsu" : "mal";
    return hits.map((hit) => normalizeExternalMedia(source === "kitsu" ? { ...hit, id: hit.kitsu_id } : hit, source)).filter(Boolean).map((item) => ({ item, score: titleSearchScore(item, query) })).filter(({ score }) => score >= 50).sort((x, y) => y.score - x.score).map(({ item }) => item);
  } catch { return []; }
}
async function fetchExternalDetail(id) {
  const source = String(id).startsWith("mal-") ? "mal" : String(id).startsWith("kitsu-") ? "kitsu" : "";
  if (!source) throw new Error("Unsupported catalogue ID.");
  const numericId = String(id).slice(source.length + 1);
  const response = await fetch("/api/catalog-detail?source=" + source + "&id=" + encodeURIComponent(numericId), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error("The backup catalogue detail is temporarily unavailable.");
  const payload = await response.json();
  const item = normalizeExternalMedia(payload.data, source);
  if (!item) throw new Error("The backup catalogue returned an invalid anime entry.");
  return item;
}

function titleSearchScore(anime, query) {
  return scoreTitleMatch(
    [anime?.display, anime?.titleRomaji, anime?.titleNative, ...(anime?.titleAliases || [])],
    query
  );
}

function rankSearchResults(items, query) {
  const unique = [...new Map((items || []).filter(Boolean).map((item) => [String(item.id), item])).values()];
  // AniList can return fuzzy, unrelated matches for short or ambiguous terms.
  // Do not display those as if they were the requested anime: require a real
  // title/token match, then rank the strongest match first.
  return unique
    .map((item) => ({ item, score: titleSearchScore(item, query) }))
    .filter(({ score }) => score >= 50)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

async function searchMalTitles(query) {
  const response = await fetch(`/api/mal-search?q=${encodeURIComponent(query)}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return [];
  const payload = await response.json();
  return Array.isArray(payload?.data) ? payload.data : [];
}

function expandedSearchVariants(query) {
  const base = searchVariants(query);
  const normalized = String(query || "").toLocaleLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const knownAliases = {
    "tokyo revenge": ["Tokyo Revengers"],
    "tokyo revenger": ["Tokyo Revengers"],
    "dragon ballz": ["Dragon Ball Z"],
    "boku no hero": ["Boku no Hero Academia", "My Hero Academia"],
    "my hero": ["My Hero Academia"],
    "kimetsu no yaiba": ["Demon Slayer Kimetsu no Yaiba"],
    "shingeki no kyojin": ["Attack on Titan"],
  };
  // Keep the user's exact spelling first, then put a known canonical title
  // immediately after it. This prevents generic punctuation/stem variants
  // from pushing important aliases (e.g. "Tokyo Revenge" -> "Tokyo Revengers")
  // out of the request budget and keeps quick search responsive.
  const canonical = knownAliases[normalized] || [];
  return [...new Set([base[0], ...canonical, ...base.slice(1)])].slice(0, 2);
}

async function callAniListUncached(body) {
  const key = JSON.stringify(body);
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  let result;
  // Use the same-origin Vercel AniList proxy consistently for every catalog
  // request. The legacy Base44 "anilist" function is not a catalog source.
  if (body.action === "by_id" && /^(mal|kitsu)-/.test(String(body.id))) {
    result = { item: await fetchExternalDetail(body.id), items: [], pageInfo: null };
  } else if (body.action === "by_id") {
    const id = Number(body.id);
    if (!id) throw new Error("A numeric anime id is required.");
    const data = await graphql(DETAIL_QUERY, { id });
    if (!data?.Media) throw new Error("That anime could not be found.");
    result = { item: normalize(data.Media), items: [], pageInfo: null };
  } else if (body.action === "search") {
    const variables = buildListVariables(body);
    if (!variables) return { items: [], pageInfo: null, item: null };
    const payload = await withRetries(async () => {
      const response = await fetch(`/api/anime-search?q=${encodeURIComponent(variables.search)}&page=${variables.page}`, {
        headers: { Accept: "application/json" },
        // The proxy bounds upstream calls and returns partial results; this
        // extra headroom covers cold starts and brief network jitter.
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        const error = new Error(details.error || "Anime search providers are temporarily unavailable.");
        error.status = response.status;
        error.retryable = response.status === 429 || response.status >= 500;
        throw error;
      }
      try {
        return await response.json();
      } catch {
        const error = new Error("Anime search returned an unreadable response.");
        error.retryable = true;
        throw error;
      }
    }, { retries: 1 });
    const aniItems = (payload.anilist || []).map(normalize).filter(Boolean);
    const externalItems = [
      ...(payload.mal || []).map((raw) => normalizeExternalMedia(raw, "mal")),
      ...(payload.kitsu || []).map((raw) => normalizeExternalMedia(raw, "kitsu")),
    ].filter(Boolean);
    const ranked = rankSearchResults([...aniItems, ...externalItems], variables.search);
    const merged = [];
    const titleKey = (value) => String(value || "").toLocaleLowerCase().normalize("NFKD")
      .replace(/[\\u0300-\\u036f]/g, "").replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();
    const titleKeys = (item) => [
      item?.display, item?.titleRomaji, item?.titleNative, ...(item?.titleAliases || []),
    ].map(titleKey).filter(Boolean);
    for (const item of ranked) {
      const keys = new Set(titleKeys(item));
      const existingIndex = merged.findIndex((other) =>
        String(other.id) === String(item.id) || titleKeys(other).some((key) => keys.has(key))
      );
      if (existingIndex < 0) merged.push({ ...item, sources: [item.source] });
      else {
        const current = merged[existingIndex];
        merged[existingIndex] = {
          ...current,
          sources: [...new Set([...(current.sources || [current.source]), item.source])],
        };
      }
    }
    result = {
      items: merged,
      pageInfo: payload.pageInfo || {
        total: merged.length, currentPage: 1, lastPage: 1, hasNextPage: false,
      },
      providers: payload.providers || {},
      item: null,
    };
  } else {
    const variables = buildListVariables(body);
    if (!variables) return { items: [], pageInfo: null, item: null };
    // Start the independent catalogue immediately instead of waiting for
    // AniList first. This prevents a slow primary provider from delaying the
    // first usable home rows; both sources are still merged when ready.
    const feedPromise = (async () => {
      let malItems = [];
      let kitsuItems = [];
      let feedInfo = {};
      try {
        const response = await fetch(`/api/catalog-feed?mode=${encodeURIComponent(body.action || "popular")}&page=${variables.page}`, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(7500),
        });
        if (response.ok) {
          feedInfo = await response.json();
          malItems = (feedInfo.mal || []).map((row) => normalizeExternalMedia(row, "mal")).filter(Boolean);
          kitsuItems = (feedInfo.kitsu || []).map((row) => normalizeExternalMedia(row, "kitsu")).filter(Boolean);
        }
      } catch { /* The primary catalogue can still serve the page. */ }
      return { malItems, kitsuItems, feedInfo };
    })();

    let aniItems = [];
    let aniPageInfo = null;
    let aniError = null;
    try {
      // List pages use one bounded primary request: the independent catalogue
      // is already running in parallel, so serial retry backoff only adds delay.
      const data = await fetchGraphQL(LIST_QUERY, variables);
      if (!data?.Page) throw new Error("AniList returned an invalid catalogue response.");
      aniItems = (data.Page.media || []).map(normalize).filter(Boolean);
      aniPageInfo = data.Page.pageInfo || null;
    } catch (error) { aniError = error; }

    // Merge both sources once their parallel requests have settled.
    const { malItems, kitsuItems, feedInfo } = await feedPromise;

    const allItems = [...aniItems];
    const titleKey = (value) => String(value || "").toLocaleLowerCase().normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const keysFor = (item) => [item?.display, item?.titleRomaji, item?.titleNative, ...(item?.titleAliases || [])]
      .map(titleKey).filter(Boolean);
    for (const external of [...malItems, ...kitsuItems]) {
      const aliases = new Set(keysFor(external));
      const index = allItems.findIndex((item) =>
        String(item.id) === String(external.id) || keysFor(item).some((key) => aliases.has(key))
      );
      if (index < 0) allItems.push({ ...external, sources: [external.source] });
      else {
        const current = allItems[index];
        allItems[index] = { ...current, sources: [...new Set([...(current.sources || [current.source]), external.source])] };
      }
    }
    if (!allItems.length && aniError) throw aniError;
    const total = Math.max(Number(aniPageInfo?.total) || 0,
      (Number(feedInfo.totals?.jikan) || 0) + (Number(feedInfo.totals?.kitsu) || 0));
    result = {
      items: allItems,
      pageInfo: {
        total: total || allItems.length,
        currentPage: variables.page,
        lastPage: Math.max(Number(aniPageInfo?.lastPage) || 1, Math.ceil(total / 25) || 1),
        hasNextPage: Boolean(aniPageInfo?.hasNextPage || feedInfo.hasNext),
      },
      providers: { anilist: aniError ? "unavailable" : "ok", ...(feedInfo.providers || {}) },
      item: null,
    };
  }

  if (cache.size > 200) cache.clear();
  // A genuinely empty list is cached only briefly, so a transient provider
  // hiccup can never stick as "zero results" for the full TTL. Failures are
  // never cached at all (the throw above bypasses this line).
  const ttl = result.items?.length ? TTL : 30 * 1000;
  cache.set(key, { value: result, expires: Date.now() + ttl });
  return result;
}

const malCache = new Map();
export async function fetchMalRating(title) {
 if(!title)return null;const cached=malCache.get(title);if(cached&&cached.expires>Date.now())return cached.value;
 try{const response=await fetch("/api/catalog-ratings?q="+encodeURIComponent(title),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error("Kitsu rating unavailable");const payload=await response.json(),hit=(payload.ratings||[]).find(x=>x?.rating&&x?.title),rating=hit?{score:Number(hit.rating),rank:null,id:hit.id,source:"Kitsu"}:null;malCache.set(title,{value:rating,expires:Date.now()+(rating?TTL:30000)});return rating;}
 catch{malCache.set(title,{value:null,expires:Date.now()+30000});return null;}
}
export async function fetchProviderStatus() {
  try {
    const response = await base44.functions.invoke("videoProvider", { action: "status" });
    return response?.data || null;
  } catch {
    return null;
  }
}


const inFlightRequests = new Map();

export function callAniList(body) {
  const key = JSON.stringify(body);
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
  if (inFlightRequests.has(key)) return inFlightRequests.get(key);

  const request = callAniListUncached(body).finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, request);
  return request;
}
