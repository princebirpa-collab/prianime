import { useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { getProfile } from "@/lib/profile";
import { listProgress, saveProgress } from "@/lib/library";
import { getWatchProgress } from "@/lib/supabaseSync";
import { syncWatchHistory } from "@/lib/watchHistorySync";
import { buildVidstuckUrl } from "@/components/video/vidstuckUrls";

function coordinate(value, min) {
  if (value == null || value === "") return undefined;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= 9999 ? number : undefined;
}

function newestRow(rows) {
  return rows.filter(Boolean).sort((a, b) => {
    const aTime = Date.parse(a.updated_date || a.updated_at || a.created_date || 0) || 0;
    const bTime = Date.parse(b.updated_date || b.updated_at || b.created_date || 0) || 0;
    return bTime - aTime;
  })[0] || null;
}

export default function useAnimePlayback(anime, match) {
  const [params, setParams] = useSearchParams();
  const lastSaved = useRef(0);
  const ownerRef = getProfile().id;

  const history = useQuery({
    queryKey: ["anime-playback-resume", anime.id, ownerRef],
    queryFn: async () => {
      const [localRows, cloudRows] = await Promise.all([
        listProgress("anime").catch(() => []),
        getWatchProgress("anime", anime.id).catch(() => []),
      ]);
      const supabaseRows = cloudRows.map((row) => ({
        id: `supabase_${row.media_id}_${row.season}_${row.episode}`,
        owner_ref: ownerRef,
        kind: "anime",
        ref_id: String(row.media_id),
        title: row.title || anime.display || "",
        cover: row.poster_url || anime.cover || "",
        episode: Number(row.episode) || 1,
        actual_episode: Number(row.episode) || 1,
        season: Number(row.season) || 1,
        position: Number(row.position_seconds) || 0,
        duration: Number(row.duration_seconds) || 0,
        link: `/watch?anime=${encodeURIComponent(String(row.media_id))}&season=${Number(row.season) || 1}&episode=${Number(row.episode) || 1}`,
        updated_date: row.updated_at || "",
      }));
      const local = localRows.find((entry) => String(entry.ref_id) === String(anime.id));
      const cloud = supabaseRows.find((entry) => String(entry.ref_id) === String(anime.id));
      return newestRow([local, cloud]);
    },
    retry: false, staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
  });

  const save = useMutation({
    mutationFn: async (entry) => {
      const local = await saveProgress(entry);
      await syncWatchHistory({ push: true, pull: false });
      return local;
    },
  });

  const saved = history.data;
  const prior = new URLSearchParams(saved?.link?.split("?")[1] || "");
  const explicit = coordinate(params.get("episode"), 1) !== undefined;
  const season = coordinate(params.get("season"), 0) ?? (!explicit ? coordinate(prior.get("season"), 0) : undefined) ?? match.season;
  const episode = coordinate(params.get("episode"), 1) ?? coordinate(prior.get("episode"), 1) ?? Math.max(1, 1 + match.episodeOffset);
  const sameEpisode = Number(prior.get("season")) === season && Number(prior.get("episode")) === episode;
  const startAt = sameEpisode && Number(saved?.duration) - Number(saved?.position) > 10 ? Number(saved.position) : 0;
  const link = (s, e) => `/watch?anime=${anime.id}&season=${s}&episode=${e}`;

  const selectEpisode = (s, e) => {
    const next = new URLSearchParams(params);
    next.set("season", String(s));
    next.set("episode", String(e));
    lastSaved.current = 0;
    setParams(next);
  };

  const onProgress = (position, duration, detail = {}) => {
    const now = Date.now();
    if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0 || position < 0 || now - lastSaved.current < 5000 || save.isPending) return;
    lastSaved.current = now;
    const s = detail.season ?? season;
    const e = detail.episode ?? episode;
    save.mutate({
      kind: "anime", ref_id: anime.id, title: anime.display, cover: anime.cover,
      episode: s === match.season ? Math.max(1, e - match.episodeOffset) : e,
      season: s, actualEpisode: e, position, duration, link: link(s, e),
    });
  };

  return {
    season, episode, startAt, selectEpisode, onProgress,
    src: buildVidstuckUrl({ ...match, season, episode }),
    ready: !history.isPending,
    historyError: history.error || save.error,
  };
}
