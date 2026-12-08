import { useNavigate } from "react-router-dom";
import { Play, ExternalLink } from "lucide-react";
import useAnimeSource from "@/components/video/useAnimeSource";

export default function AnimeStreamLink({ anime }) {
  const navigate = useNavigate();
  const animeId = String(anime?.id || "");
  const validCatalogueId = /^(?:[1-9]\d{0,8}|mal-[1-9]\d{0,11}|kitsu-[1-9]\d{0,11})$/.test(animeId);
  const source = useAnimeSource(validCatalogueId ? animeId : null);

  const openAllServers = () => {
    if (!validCatalogueId) return;
    const params = new URLSearchParams({ anime: animeId });
    if (source.data?.mediaType === "tv") {
      params.set("season", String(Math.max(0, Number(source.data.season) || 1)));
      params.set("episode", String(Math.max(1, 1 + (Number(source.data.episodeOffset) || 0))));
    }
    // Keep playback inside the established anime screening route. Its
    // ServerVideoPlayer owns the unified VidStuck/alternate-provider bar.
    navigate(`/watch?${params.toString()}`);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={openAllServers}
        disabled={!validCatalogueId}
        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        Watch anime · All servers
      </button>
      {source.data?.tmdbId ? (
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          Verified {source.data.mediaType.toUpperCase()} match · TMDB {source.data.tmdbId}
          <a href={source.data.tmdbUrl} target="_blank" rel="noopener noreferrer" aria-label="Open TMDB match" className="hover:text-primary">
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </span>
      ) : validCatalogueId ? (
        <span className="text-[11px] text-muted-foreground">
          {source.isPending ? "Checking available playback matches…" : source.isError ? "Playback matching is temporarily unavailable. The catalogue player remains available." : "Available providers appear together on the anime watch page when a verified match is found."}
        </span>
      ) : (
        <span className="text-[11px] text-muted-foreground">No supported catalogue ID is available for this title.</span>
      )}
    </div>
  );
}
