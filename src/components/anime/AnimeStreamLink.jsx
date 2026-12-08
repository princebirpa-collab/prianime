import { useNavigate } from "react-router-dom";
import { Play, ExternalLink } from "lucide-react";
import useAnimeSource from "@/components/video/useAnimeSource";

export default function AnimeStreamLink({ anime }) {
  const navigate = useNavigate();
  const animeId = String(anime?.id || "");
  const validCatalogueId = /^(?:[1-9]\d{0,8}|mal-[1-9]\d{0,11}|kitsu-[1-9]\d{0,11})$/.test(animeId);
  const source = useAnimeSource(validCatalogueId ? animeId : null);

  const openAnime = () => {
    if (!validCatalogueId) return;
    navigate(`/watch?anime=${encodeURIComponent(animeId)}`);
  };

  const openMappedPlayer = () => {
    const match = source.data;
    if (!match?.tmdbId || !["movie", "tv"].includes(match.mediaType)) return;
    const season = Math.max(1, Number(match.season) || 1);
    const episode = Math.max(1, 1 + (Number(match.episodeOffset) || 0));
    const params = new URLSearchParams({
      id: String(match.tmdbId),
      type: match.mediaType,
      server: "0",
    });
    if (match.mediaType === "tv") {
      params.set("season", String(season));
      params.set("episode", String(episode));
    }
    navigate(`/player?${params.toString()}`);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={openAnime}
          disabled={!validCatalogueId}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          Watch anime
        </button>
        {source.data?.tmdbId && (
          <button
            type="button"
            onClick={openMappedPlayer}
            className="inline-flex items-center gap-2 rounded-full border border-primary/60 px-5 py-3 text-sm font-semibold text-primary transition hover:bg-primary/10"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Play with PRI Player
          </button>
        )}
      </div>
      {source.data ? (
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          Verified {source.data.mediaType.toUpperCase()} match · TMDB {source.data.tmdbId}
          <a href={source.data.tmdbUrl} target="_blank" rel="noopener noreferrer" aria-label="Open TMDB match" className="hover:text-primary">
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </span>
      ) : validCatalogueId ? (
        <span className="text-[11px] text-muted-foreground">
          {source.isPending ? "Checking available playback matches…" : source.isError ? "Playback matching is temporarily unavailable. Watch anime remains available." : "A PRI Player button appears when a verified TMDB match is found."}
        </span>
      ) : (
        <span className="text-[11px] text-muted-foreground">No supported catalogue ID is available for this title.</span>
      )}
    </div>
  );
}
