import { useNavigate } from "react-router-dom";
import { Play } from "lucide-react";
import useAnimeSource from "@/components/video/useAnimeSource";
import { getResumeTarget } from "@/player/watchHistory";

export default function AnimeStreamLink({ anime }) {
  const navigate = useNavigate();
  const animeId = String(anime?.id || "");
  const validCatalogueId = /^(?:[1-9]\d{0,8}|mal-[1-9]\d{0,11}|kitsu-[1-9]\d{0,11})$/.test(animeId);
  const source = useAnimeSource(validCatalogueId ? animeId : null);

  const openAllServers = () => {
    if (!validCatalogueId) return;
    const tmdbId = String(source.data?.tmdbId || "").trim();
    if (/^\d+$/.test(tmdbId)) {
      const type = source.data?.mediaType === "movie" ? "movie" : "tv";
      const history = getResumeTarget(type, tmdbId);
      const params = new URLSearchParams({
        type,
        id: tmdbId,
        title: anime.display || anime.titleRomaji || "Anime",
        poster: anime.cover || "",
      });
      if (type === "tv") {
        params.set("season", String(history?.season || Math.max(1, Number(source.data.season) || 1)));
        params.set("episode", String(history?.episode || Math.max(1, 1 + (Number(source.data.episodeOffset) || 0))));
      }
      if (history?.serverKey) params.set("server", history.serverKey);
      navigate(`/player?${params.toString()}`);
      return;
    }
    const params = new URLSearchParams({ anime: animeId });
    if (source.data?.mediaType === "tv") {
      params.set("season", String(Math.max(1, Number(source.data.season) || 1)));
      params.set("episode", String(Math.max(1, 1 + (Number(source.data.episodeOffset) || 0))));
    }
    navigate(`/watch?${params.toString()}`);
  };

  return (
    <button type="button" onClick={openAllServers} disabled={!validCatalogueId || source.isLoading} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
      {source.data?.tmdbId && getResumeTarget(source.data.mediaType === "movie" ? "movie" : "tv", source.data.tmdbId) ? "Continue Watching" : "Watch anime"}
    </button>
  );
}
