import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Play, X } from "lucide-react";
import { Image } from "@/components/ui/image";
import { listProgress } from "@/lib/library";
import { percent, formatClock } from "@/lib/format";
import { communityRequest } from "@/lib/communityApi";
import { getProfile } from "@/lib/profile";
import { getContinueWatching, removeContinueWatching } from "@/player/watchHistory";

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
    season: Number(row.season) || 1, position: Number(row.positionSec) || 0,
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
        if (!current || nextTime >= currentTime) byAnime.set(key, row);
      });
      const playerRows = getContinueWatching().map(playerProgress);
      const merged = [...videos, ...byAnime.values(), ...playerRows]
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
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("pri-anime:progress-updated", refresh);
      window.removeEventListener("pri-player:history-updated", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const removePlayerRow = (row) => {
    removeContinueWatching(row.type, row.tmdbId, row.season, row.episode);
    setRows((current) => current.filter((item) => item.id !== row.id));
  };

  if (loading || rows.length === 0) return null;

  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 pt-14 sm:px-6 lg:px-10">
      <div className="flex items-end justify-between"><div><p className="text-[11px] uppercase tracking-[0.28em] text-primary">Pick up where you left off</p><h2 className="mt-2 font-display text-2xl font-medium sm:text-3xl">Continue watching</h2></div><Link to="/library" className="text-xs uppercase tracking-[0.16em] text-muted-foreground transition hover:text-primary">Library</Link></div>
      <div className="no-scrollbar mt-5 flex gap-3 overflow-x-auto pb-1">
        {rows.map((row) => {
          const episode = Number(row.actual_episode || row.episode) || 0;
          const progressLabel = Number(row.duration) > 0 ? `${Math.round(percent(row.position, row.duration))}% · ${formatClock(row.position)} / ${formatClock(row.duration)}` : row.kind === "anime" ? "Recently viewed" : "Video";
          const episodeLabel = row.kind === "player" ? (row.type === "tv" ? `S${Number(row.season) || 1} · E${episode}` : "Movie") : row.kind === "anime" ? (episode ? `S${Number(row.season) || 1} · E${episode}` : "Anime") : (row.episode ? `Episode ${row.episode}` : "Video");
          return (
            <div key={row.id} className="relative w-[220px] shrink-0 overflow-hidden rounded-xl border border-border/50 bg-card/50 glow-hover">
              <Link to={resumeUrl(row)} aria-label={`Continue ${row.title}`} className="group block">
                <div className="relative aspect-video overflow-hidden bg-muted">
                  {row.cover ? <Image src={row.cover} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="h-full w-full bg-gradient-to-br from-secondary to-background" />}
                  <span className="absolute inset-0 grid place-items-center bg-black/35 opacity-0 transition group-hover:opacity-100"><Play className="h-5 w-5 fill-primary text-primary" aria-hidden="true" /></span>
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20"><span className="block h-full bg-primary" style={{ width: `${percent(row.position, row.duration)}%` }} /></span>
                </div>
                <div className="p-3"><p className="line-clamp-1 pr-5 text-sm text-foreground">{row.title}</p><p className="mt-1 truncate text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{episodeLabel} · {progressLabel}</p></div>
              </Link>
              {row.kind === "player" && <button type="button" onClick={() => removePlayerRow(row)} aria-label={`Remove ${row.title} from continue watching`} className="absolute right-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/75 text-white/80 transition hover:bg-red-600 hover:text-white"><X className="h-3.5 w-3.5" /></button>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
