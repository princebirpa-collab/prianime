import { getProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabaseClient";
import { currentUser, getMyWatchlist, addToWatchlist, removeFromWatchlist } from "@/lib/supabaseSync";

const PROGRESS_KEY = "pri-anime:watch-progress:v1";
const SAVED_KEY = "pri-anime:saved-library:v1";

const owner = () => getProfile().id;

// Shared helpers used by the Supabase watch-history sync module.
export function mediaTypeForKind(kind) {
  if (kind === "movie") return "movie";
  if (kind === "tv" || kind === "series") return "tv";
  return "anime";
}

export function snapshotLocalProgress() {
  return localRowsFor();
}

export function mergeCloudProgress(rows = []) {
  const profileId = owner();
  const local = readRows(PROGRESS_KEY).filter((row) => row.owner_ref === profileId);
  const cloudRows = (Array.isArray(rows) ? rows : []).map((row) => {
    const kind = row.media_type === "movie" ? "movie" : row.media_type === "tv" ? "tv" : "anime";
    return {
      id: `cloud_progress_${profileId}_${kind}_${row.media_id}`,
      owner_ref: profileId,
      kind,
      ref_id: String(row.media_id ?? ""),
      title: row.title || "",
      cover: row.poster_url || "",
      season: Number(row.season) > 0 ? Number(row.season) : 1,
      episode: Number(row.episode) || 0,
      actual_episode: Number(row.episode) || 0,
      position: Math.max(0, Math.round(Number(row.position_seconds) || 0)),
      duration: Math.max(0, Math.round(Number(row.duration_seconds) || 0)),
      link: "",
      created_date: row.created_at || row.updated_at || new Date().toISOString(),
      updated_date: row.updated_at || row.created_at || new Date().toISOString(),
      cloud_only: true,
    };
  }).filter((row) => row.ref_id);
  const byKey = new Map(local.map((row) => [`${row.kind}:${row.ref_id}`, row]));
  for (const row of cloudRows) {
    const key = `${row.kind}:${row.ref_id}`;
    const current = byKey.get(key);
    if (!current || (Date.parse(row.updated_date) || 0) > (Date.parse(current.updated_date) || 0)) {
      byKey.set(key, row);
    }
  }
  const others = readRows(PROGRESS_KEY).filter((row) => row.owner_ref !== profileId);
  writeRows(PROGRESS_KEY, [...others, ...byKey.values()]);
  return [...byKey.values()];
}

export function stripCloudOnlyProgress() {
  const profileId = owner();
  writeRows(PROGRESS_KEY, readRows(PROGRESS_KEY).filter((row) => row.owner_ref !== profileId || !row.cloud_only));
}

function readRows(key) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeRows(key, rows) {
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    // Keep the UI usable if browser storage is unavailable or full.
  }
}

function localRowsFor(kind) {
  const profileId = owner();
  return readRows(PROGRESS_KEY)
    .filter((row) => row.owner_ref === profileId && (!kind || row.kind === kind))
    .map((row) => {
      // Backfill episode metadata for older local history entries from their
      // saved watch URL, without discarding any existing progress.
      let params;
      try { params = new URLSearchParams(String(row.link || "").split("?")[1] || ""); } catch { params = new URLSearchParams(); }
      const season = Number(row.season ?? params.get("season") ?? 1);
      const actualEpisode = Number(row.actual_episode ?? params.get("episode") ?? row.episode ?? 0);
      return {
        ...row,
        season: Number.isFinite(season) && season > 0 ? season : 1,
        actual_episode: Number.isFinite(actualEpisode) && actualEpisode > 0 ? actualEpisode : 0,
      };
    })
    .sort((a, b) => String(b.updated_date || "").localeCompare(String(a.updated_date || "")));
}

// Signed-in watchlists use Supabase; favorites remain local until a dedicated
// favorites table is added. Guests retain their existing device-local library.
export async function listSaved(kind) {
  if (kind === "watchlist" && isSupabaseConfigured) {
    const user = await currentUser();
    if (user) {
      const cloudRows = await getMyWatchlist();
      return cloudRows.map((row) => ({
        id: `cloud_saved_${row.media_type}_${row.media_id}`,
        owner_ref: user.id,
        kind,
        anime_id: String(row.media_id),
        title: row.title || "",
        cover: row.poster_url || "",
        status: row.status || "plan_to_watch",
        created_date: row.added_at || "",
      }));
    }
  }
  return readRows(SAVED_KEY)
    .filter((row) => row.owner_ref === owner() && row.kind === kind)
    .sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")));
}

export async function toggleSaved(anime, kind) {
  const animeId = String(anime.id ?? anime.anime_id ?? "");
  if (kind === "watchlist" && isSupabaseConfigured) {
    const user = await currentUser();
    if (user) {
      const existing = (await getMyWatchlist()).find((row) => String(row.media_id) === animeId && row.media_type === "anime");
      if (existing) {
        await removeFromWatchlist("anime", animeId);
        return false;
      }
      await addToWatchlist({
        media_type: "anime",
        media_id: animeId,
        title: anime.display || anime.title || "",
        poster_url: anime.cover || "",
        status: "plan_to_watch",
      });
      return true;
    }
  }

  const profileId = owner();
  const rows = readRows(SAVED_KEY);
  const index = rows.findIndex(
    (row) => row.owner_ref === profileId && row.kind === kind && String(row.anime_id) === animeId
  );
  if (index >= 0) {
    rows.splice(index, 1);
    writeRows(SAVED_KEY, rows);
    return false;
  }
  rows.push({
    id: `local_saved_${profileId}_${kind}_${animeId}`,
    owner_ref: profileId,
    kind,
    anime_id: animeId,
    title: anime.display || anime.title || "",
    cover: anime.cover || "",
    banner: anime.banner || "",
    score: anime.score ?? undefined,
    episodes: anime.episodes ?? undefined,
    format: anime.format || "",
    genres: (anime.genres || []).slice(0, 6),
    created_date: new Date().toISOString(),
  });
  writeRows(SAVED_KEY, rows);
  return true;
}

export async function listProgress(kind) {
  return localRowsFor(kind);
}

export async function saveProgress(entry) {
  const profileId = owner();
  const refId = String(entry.ref_id);
  const rows = readRows(PROGRESS_KEY);
  const foundIndex = rows.findIndex(
    (row) => row.owner_ref === profileId && row.kind === entry.kind && String(row.ref_id) === refId
  );
  const now = new Date().toISOString();
  const previous = foundIndex >= 0 ? rows[foundIndex] : null;
  const payload = {
    id: previous?.id || `local_progress_${profileId}_${entry.kind}_${refId}`,
    owner_ref: profileId,
    kind: entry.kind,
    ref_id: refId,
    title: entry.title || previous?.title || "",
    cover: entry.cover || previous?.cover || "",
    episode: entry.episode ?? previous?.episode ?? 0,
    season: entry.season ?? previous?.season ?? 1,
    actual_episode: entry.actualEpisode ?? entry.actual_episode ?? previous?.actual_episode ?? entry.episode ?? 0,
    position: Math.max(0, Math.round(entry.position ?? 0)),
    duration: Math.max(0, Math.round(entry.duration ?? 0)),
    link: entry.link || previous?.link || "",
    created_date: previous?.created_date || now,
    updated_date: now,
  };

  if (foundIndex >= 0) rows[foundIndex] = payload;
  else rows.push(payload);
  writeRows(PROGRESS_KEY, rows);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("pri-anime:progress-updated"));
  return payload;
}

export async function clearProgress(entryId, kind, refId) {
  const profileId = owner();
  const rows = readRows(PROGRESS_KEY);
  const remaining = rows.filter((row) => {
    if (row.owner_ref !== profileId) return true;
    if (entryId && row.id === entryId) return false;
    return !(kind && refId != null && row.kind === kind && String(row.ref_id) === String(refId));
  });
  writeRows(PROGRESS_KEY, remaining);
  return true;
}

export async function recordAnimeView(anime) {
  const refId = String(anime.id);
  const existing = localRowsFor("anime").find((row) => String(row.ref_id) === refId);
  if (existing) return existing;

  return saveProgress({
    kind: "anime",
    ref_id: refId,
    title: anime.display || anime.title,
    cover: anime.cover || "",
    episode: 0,
    position: 0,
    duration: 0,
    link: `/anime/${refId}`,
  });
}
