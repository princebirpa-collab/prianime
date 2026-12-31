import { deleteWatchProgress } from "@/lib/supabaseSync";
const STORAGE_KEY = "continueWatching";
const MAX_ITEMS = 20;

function readStorage() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value.filter((row) => row && typeof row === "object" && !Array.isArray(row)) : [];
  } catch {
    return [];
  }
}

function writeStorage(rows) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(0, MAX_ITEMS)));
    window.dispatchEvent(new CustomEvent("pri-player:history-updated"));
  } catch {
    // Storage can be unavailable in private browsing or restricted contexts.
  }
}

function sameTitle(row, entry) {
  return row.type === entry.type && String(row.tmdbId) === String(entry.tmdbId);
}

function sameEpisode(row, entry) {
  return sameTitle(row, entry)
    && Number(row.season || 0) === Number(entry.season || 0)
    && Number(row.episode || 0) === Number(entry.episode || 0);
}

export function getContinueWatching() {
  return readStorage().sort((a, b) => (Date.parse(b.updatedAt || "") || 0) - (Date.parse(a.updatedAt || "") || 0));
}

export function upsertContinueWatching(entry) {
  if (!entry || typeof entry !== "object" || !entry.type || !entry.tmdbId) return getContinueWatching();
  const normalized = {
    type: entry.type === "tv" ? "tv" : "movie",
    tmdbId: String(entry.tmdbId),
    season: entry.type === "tv" ? Number(entry.season) || 1 : 0,
    episode: entry.type === "tv" ? Number(entry.episode) || 1 : 0,
    serverKey: String(entry.serverKey || "elfura"),
    positionSec: Math.max(0, Number(entry.positionSec) || 0),
    durationSec: Math.max(0, Number(entry.durationSec) || 0),
    title: String(entry.title || "Untitled"),
    posterPath: String(entry.posterPath || ""),
    updatedAt: new Date().toISOString(),
  };
  const rows = readStorage();
  const previous = rows.find((row) => sameEpisode(row, normalized)) || {};
  // Keep legacy and provider metadata fields (audioLanguage/sub/audio/quality,
  // server, position/duration/t, timestamps, IDs and poster aliases) intact.
  const merged = { ...previous, ...entry, ...normalized };
  const remaining = rows.filter((row) => !sameEpisode(row, normalized));
  remaining.unshift(merged);
  writeStorage(remaining.slice(0, MAX_ITEMS));
  return getContinueWatching();
}

export function getResumeTarget(type, tmdbId) {
  return getContinueWatching().find((row) => row.type === type && String(row.tmdbId) === String(tmdbId)) || null;
}

export function mergeCloudContinueWatching(rows) {\n  const local = readStorage(); let changed = false;\n  for (const cloud of rows || []) { const type = cloud.media_type === "tv" ? "tv" : cloud.media_type === "movie" ? "movie" : null; if (!type) continue; const entry = { type, tmdbId: String(cloud.media_id), season: type === "tv" ? Number(cloud.season) || 1 : 0, episode: type === "tv" ? Number(cloud.episode) || 1 : 0, serverKey: "elfura", positionSec: Number(cloud.position_seconds) || 0, durationSec: Number(cloud.duration_seconds) || 0, title: cloud.title || "Untitled", posterPath: cloud.poster_url || "", updatedAt: cloud.updated_at }; const i = local.findIndex(r => sameEpisode(r, entry)); const prev = i >= 0 ? local[i] : null; const hasProgress = r => Number(r?.positionSec) > 0 || Number(r?.durationSec) > 0; const cloudWins = !prev || (hasProgress(entry) && !hasProgress(prev)) || (hasProgress(entry) === hasProgress(prev) && (Date.parse(entry.updatedAt || "") || 0) >= (Date.parse(prev.updatedAt || "") || 0)); if (cloudWins) { local.splice(i >= 0 ? i : local.length, i >= 0 ? 1 : 0, { ...prev, ...entry, serverKey: prev?.serverKey || entry.serverKey, _cloudOnly: !prev }); changed = true; } } if (changed) writeStorage(local); return changed; }\n\nexport function stripCloudOnlyContinueWatching() { const rows = readStorage().filter(row => !row._cloudOnly); writeStorage(rows); }\n\nexport function removeContinueWatching(type, tmdbId, season, episode) {
  const rows = readStorage().filter((row) => !sameEpisode(row, { type, tmdbId, season, episode }));
  writeStorage(rows);
  return getContinueWatching();
}
