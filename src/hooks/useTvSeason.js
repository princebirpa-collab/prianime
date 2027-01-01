import { useQuery } from "@tanstack/react-query";

async function fetchTvSeason(tmdbId, season) {
  const id = String(tmdbId || "").trim();
  if (!/^[1-9]\d{0,11}$/.test(id)) return null;
  const params = new URLSearchParams({ id });
  if (season != null) params.set("season", String(season));
  const response = await fetch(`/api/tv-season?${params.toString()}`, {
    headers: { Accept: "application/json" },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Episode lookup failed (HTTP ${response.status}).`);
  }
  return data;
}

// Series meta: title, overview and the season list for the season picker.
export function useTvSeasons(tmdbId) {
  const id = String(tmdbId || "").trim();
  return useQuery({
    queryKey: ["tv-season-meta", id],
    queryFn: () => fetchTvSeason(id),
    enabled: /^[1-9]\d{0,11}$/.test(id),
    staleTime: 6 * 60 * 60 * 1000,
    retry: 1,
  });
}

// Episodes of one season: [{ number, title, overview, still, airDate, runtime }].
export function useTvSeason(tmdbId, season) {
  const id = String(tmdbId || "").trim();
  const value = Number(season);
  return useQuery({
    queryKey: ["tv-season-episodes", id, value],
    queryFn: () => fetchTvSeason(id, value),
    enabled: /^[1-9]\d{0,11}$/.test(id) && Number.isInteger(value) && value >= 0,
    staleTime: 6 * 60 * 60 * 1000,
    retry: 1,
  });
}