// Add your real provider IDs in EPISODE_RECORDS below.
// The sample IDs are examples only. Replace YOUR_HASH / YOUR_CODE with IDs
// supplied by the provider for the matching TMDB title, season and episode.

const EPISODE_RECORDS = {
  "tv:1399:1:1": {
    mystreamHash: "YOUR_HASH",
    streamhgCode: "YOUR_STREAMHG_CODE",
    abyssLinks: {
      Hindi: "YOUR_ABYSS_HINDI_CODE",
      Tamil: "YOUR_ABYSS_TAMIL_CODE",
    },
  },
  "tv:82856:1:1": {
    mystreamHash: "",
    streamhgCode: "",
    abyssLinks: {},
  },
  "movie:550:0:0": {
    mystreamHash: "",
    streamhgCode: "",
    abyssLinks: {},
  },
};

export function getEpisodeRecord(type, tmdbId, season = 0, episode = 0) {
  const normalizedType = type === "tv" ? "tv" : "movie";
  const normalizedSeason = normalizedType === "tv" ? Number(season) || 1 : 0;
  const normalizedEpisode = normalizedType === "tv" ? Number(episode) || 1 : 0;
  const key = `${normalizedType}:${String(tmdbId)}:${normalizedSeason}:${normalizedEpisode}`;
  const record = EPISODE_RECORDS[key] || {};
  return {
    type: normalizedType,
    tmdbId: String(tmdbId),
    season: normalizedSeason,
    episode: normalizedEpisode,
    mystreamHash: record.mystreamHash || "",
    streamhgCode: record.streamhgCode || "",
    abyssLinks: { ...(record.abyssLinks || {}) },
  };
}
