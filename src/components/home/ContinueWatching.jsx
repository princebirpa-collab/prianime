import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { History, Play, X } from "lucide-react";
import { clearProgress, listProgress, mediaTypeForKind } from "@/lib/library";
import { formatClock, percent } from "@/lib/format";
import { communityRequest } from "@/lib/communityApi";
import { getProfile } from "@/lib/profile";
import { getContinueWatching, removeContinueWatching } from "@/player/watchHistory";
import { deleteWatchProgress } from "@/lib/supabaseSync";

function cloudProgress(row, profileId) {
  return {
    id: `cloud_${row.anime_id}`, owner_ref: profileId, kind: "anime", ref_id: String(row.anime_id),
    title: row.title, cover: row.cover, episode: Number(row.episode) || 0,
    actual_episode: Number(row.episode) || 0, season: Number(row.season) || 1,
    position: Number(row.position) || 0, duration: Number(row.duration) || 0,
    link: row.link || "", updated_date: row.updated_at,
  };
}

function playerProgress(row) {
  return {
    id: `player_${row.type}_${row.tmdbId}_${row.season}_${row.episode}`,
    kind: "player", type: row.type, tmdbId: row.tmdbId, serverKey: row.serverKey,
    ref_id: String(row.tmdbId), title: row.title, cover: row.posterPath,
    episode: Number(row.episode) || 0, actual_episode: Number(row.episode) || 0,
    // Movie rows me season/episode 0 rehte hain — raw rakho taaki removeContinueWatching match kare.
    season: Number(row.season) || 0, position: Number(row.positionSec) || 0,
    duration: Number(row.durationSec) || 0, updated_date: row.updatedAt,
  };
}

function resumeUrl(row) {
  if (row.kind === "player") {
    const params = new URLSearchParams({ type: row.type, id: String(row.tmdbId), server: row.serverKey || "elfura" });
    if (row.type === "tv") {
      params.set("season", String(row.season || 1));
      params.set("episode", String(row.episode || 1));
    }
    if (row.title) params.set("title", row.title);
    if (row.cover) params.set("poster", row.cover);
    return `/player?${params.toString()}`;
  }
  if (row.kind !== "anime") return row.link || `/watch/${encodeURIComponent(row.ref_id)}`;
  const episode = Number(row.actual_episode || row.episode) || 0;
  if (episode > 0) {
    const params = new URLSearchParams({ anime: String(row.ref_id), season: String(Number(row.season) || 1), episode: String(episode) });
    return `/player?${params.toString()}`;
  }
  return row.link || `/anime/${encodeURIComponent(row.ref_id)}`;
}

function badgeFor(row) {
  const episode = Number(row.actual_episode || row.episode) || 0;
  if (episode > 0) return `EP ${episode}`;
  if (row.kind === "player") return row.type === "movie" ? "MOVIE" : "TV";
  return "RECENT";
}

function metaFor(row) {
  const episode = Number(row.actual_episode || row.episode) || 0;
  const bits = [];
  if (row.kind === "player") {
    bits.push(row.type === "tv" ? `S${Number(row.season) || 1} · E${Number(row.episode) || 1}` : "Movie");
  } else if (row.kind === "anime") {
    if (episode > 0) bits.push(`S${Number(row.season) || 1} · E${episode}`);
  } else if (episode > 0) {
    bits.push(`Episode ${episode}`);
  }
  if (Number(row.duration) > 0) {
    bits.push(`${Math.round(percent(row.position, row.duration))}%`);
    bits.push(`${formatClock(row.position)} / ${formatClock(row.duration)}`);
  } else {
    bits.push(row.kind === "anime" ? "Recently viewed" : "Saved");
  }
  return bits.join(" · ");
}

export default function ContinueWatching() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const profileId = getProfile().id;
      const [videos, localAnime, cloud] = await Promise.all([
        listProgress("video").catch(() => []),
        listProgress("anime").catch(() => []),
        communityRequest(`/watch-history?profileId=${encodeURIComponent(profileId)}`)
          .then((data) => (data.history || []).map((row) => cloudProgress(row, profileId)))
          .catch(() => []),
      ]);
      if (!alive) return;
      const byAnime = new Map();
      [...localAnime, ...cloud].forEach((row) => {
        const key = String(row.ref_id);
        const current = byAnime.get(key);
        const nextTime = Date.parse(row.updated_date || "") || 0;
        const currentTime = Date.parse(current?.updated_date || "") || 0;
        // Progress pehle, phir newest: 0-progress cloud row kabhi local resume ko na dhake.
        const hasProgress = (item) => Number(item?.position) > 0 || Number(item?.duration) > 0;
        if (!current) { byAnime.set(key, row); return; }
        if (hasProgress(row) !== hasProgress(current)) {
          if (hasProgress(row)) byAnime.set(key, row);
          return;
        }
        if (nextTime >= currentTime) byAnime.set(key, row);
      });
      const playerRows = getContinueWatching().map(playerProgress);
      // Player history (tmdbId) aur legacy video-progress rows same title ke ho
      // sakte hain — player row ko prefer karo taaki card do baar na dikhe.
      const playerIds = new Set(playerRows.map((row) => String(row.ref_id)));
      const videoRows = videos.filter((row) => !playerIds.has(String(row.ref_id)));
      const merged = [...videoRows, ...byAnime.values(), ...playerRows]
        .filter((row) => row.title)
        .sort((a, b) => (Date.parse(b.updated_date || "") || 0) - (Date.parse(a.updated_date || "") || 0))
        .slice(0, 20);
      setRows(merged);
      setLoading(false);
    };
    const refresh = () => { load(); };
    load();
    window.addEventListener("pri-anime:progress-updated", refresh);
    window.addEventListener("pri-player:history-updated", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("pri-anime:progress-updated", refresh);
      window.removeEventListener("pri-player:history-updated", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const removeRow = async (row) => {
    setRows((current) => current.filter((item) => item.id !== row.id));
    if (row.kind === "player") {
      removeContinueWatching(row.type, row.tmdbId, row.season, row.episode);
      await deleteWatchProgress(
        row.type,
        String(row.tmdbId),
        row.type === "tv" ? Math.max(1, Number(row.season) || 1) : 1,
        row.type === "tv" ? Math.max(1, Number(row.episode) || 1) : 1
      ).catch(() => {});
      return;
    }
    await clearProgress(row.id, row.kind, row.ref_id).catch(() => {});
    if (row.kind === "anime" && row.ref_id) {
      await communityRequest(`/watch-history?profileId=${encodeURIComponent(getProfile().id)}&animeId=${encodeURIComponent(row.ref_id)}`, { method: "DELETE" }).catch(() => {});
    }
    const mediaType = mediaTypeForKind(row.kind);
    await deleteWatchProgress(
      mediaType,
      String(row.ref_id),
      mediaType === "movie" ? 1 : Math.max(1, Number(row.season) || 1),
      mediaType === "movie" ? 1 : Math.max(1, Number(row.actual_episode || row.episode) || 1)
    ).catch(() => {});
  };

  if (loading || rows.length === 0) return null;

  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 pt-14 sm:px-6 lg:px-10" aria-label="Continue watching">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground sm:text-xs">
            <History size={13} aria-hidden="true" />
            Jump back in
          </p>
          <h2 className="mt-1 font-mono text-2xl font-bold italic text-foreground sm:text-3xl">Continue Watching</h2>
        </div>
        <Link to="/library" className="shrink-0 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-primary">
          View all
        </Link>
      </div>

      <div className="no-scrollbar mt-5 flex snap-x gap-3 overflow-x-auto pb-2">
        {rows.map((row) => {
          const progress = percent(row.position, row.duration);
          const hasDuration = Number(row.duration) > 0;
          return (
            <article
              key={row.id}
              className="group relative w-[236px] shrink-0 snap-start overflow-hidden rounded-2xl border border-border/60 bg-card transition-colors duration-200 hover:border-white/25"
            >
              <Link to={resumeUrl(row)} aria-label={`Continue ${row.title}`} className="block">
                <div className="relative aspect-video overflow-hidden bg-muted">
                  {row.cover ? (
                    <img src={row.cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-br from-secondary to-background" />
                  )}
                  <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" aria-hidden="true" />
                  <span className="absolute left-2.5 top-2.5 rounded-md bg-foreground px-2 py-0.5 font-mono text-[10px] font-bold leading-tight text-background">
                    {badgeFor(row)}
                  </span>
                  <span className="absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-200 group-hover:opacity-100" aria-hidden="true">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-black shadow-lg">
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    </span>
                  </span>
                  {hasDuration && (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20" aria-hidden="true">
                      <span className="block h-full bg-primary transition-[width] duration-300" style={{ width: `${progress}%` }} />
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <p className="line-clamp-1 pr-6 font-mono text-xs font-bold text-foreground">{row.title}</p>
                  <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">{metaFor(row)}</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => removeRow(row)}
                aria-label={`Remove ${row.title} from Continue Watching`}
                className="absolute right-2 top-2 z-10 grid h-6 w-6 place-items-center rounded-full border border-white/15 bg-black/70 text-white/75 opacity-0 transition-colors hover:border-red-500 hover:bg-red-600 hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}