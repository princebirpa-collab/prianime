import { useNavigate } from "react-router-dom";
import { Play } from "lucide-react";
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
    <button
      type="button"
      onClick={openAllServers}
      disabled={!validCatalogueId}
      className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
      Watch anime
    </button>
  );
}
