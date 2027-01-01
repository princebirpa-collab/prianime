import { useNavigate } from "react-router-dom";
import { Play } from "lucide-react";

export default function AnimeStreamLink({ anime, season = 1, episode = 1 }) {
  const navigate = useNavigate();
  const animeId = String(anime?.id || "");
  const validCatalogueId = /^(?:[1-9]\d{0,8}|mal-[1-9]\d{0,11}|kitsu-[1-9]\d{0,11})$/.test(animeId);

  const openAllServers = () => {
    if (!validCatalogueId) return;
    const params = new URLSearchParams({
      anime: animeId,
      title: anime.display || anime.titleRomaji || "Anime",
      poster: anime.cover || "",
      season: String(Math.max(1, Number(season) || 1)),
      episode: String(Math.max(1, Number(episode) || 1)),
    });
    navigate(`/player?${params.toString()}`);
  };

  return (
    <button type="button" onClick={openAllServers} disabled={!validCatalogueId} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
      Watch anime
    </button>
  );
}
