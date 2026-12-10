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

function validProviderCode(value) {
  const code = String(value || "").trim();
  return code && !/^YOUR_/i.test(code) ? code : "";
}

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
    mystreamHash: validProviderCode(record.mystreamHash),
    streamhgCode: validProviderCode(record.streamhgCode),
    abyssLinks: Object.fromEntries(Object.entries(record.abyssLinks || {}).filter(([, value]) => validProviderCode(value))),
    ...(record.thugtvOptions && typeof record.thugtvOptions === "object" && !Array.isArray(record.thugtvOptions)
      ? { thugtvOptions: record.thugtvOptions }
      : {}),
  };
}
