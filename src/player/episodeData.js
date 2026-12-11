// Provider-specific IDs belong here only when supplied for the exact title,
// season and episode. Example placeholders are intentionally rejected at runtime.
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

function validPositiveInteger(value) {
  if (typeof value !== "string" && typeof value !== "number") return 0;
  const text = String(value).trim();
  if (!/^[1-9]\\d{0,11}$/.test(text)) return 0;
  const number = Number(text);
  return Number.isSafeInteger(number) && number > 0 ? number : 0;
}

function validProviderCode(value) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const code = String(value).trim();
  return code && !/^YOUR_/i.test(code) ? code : "";
}

function safeAbyssLinks(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result = {};
  try {
    for (const [language, code] of Object.entries(value)) {
      const safeCode = validProviderCode(code);
      if (typeof language === "string" && language.trim() && safeCode) {
        result[language] = safeCode;
      }
    }
  } catch {
    return {};
  }
  return result;
}

export function getEpisodeRecord(type, tmdbId, season = 0, episode = 0) {
  const normalizedType = type === "movie" || type === "tv" ? type : "";
  const normalizedId = validPositiveInteger(tmdbId);
  const normalizedSeason = normalizedType === "tv" ? validPositiveInteger(season) : 0;
  const normalizedEpisode = normalizedType === "tv" ? validPositiveInteger(episode) : 0;

  const safeEmpty = {
    type: normalizedType,
    tmdbId: normalizedId ? String(normalizedId) : "",
    season: normalizedSeason,
    episode: normalizedEpisode,
    mystreamHash: "",
    streamhgCode: "",
    abyssLinks: {},
  };

  if (!normalizedType || !normalizedId || (normalizedType === "tv" && (!normalizedSeason || !normalizedEpisode))) {
    return safeEmpty;
  }

  const key = `${normalizedType}:${normalizedId}:${normalizedSeason}:${normalizedEpisode}`;
  let record = {};
  try {
    const candidate = EPISODE_RECORDS[key];
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) record = candidate;
  } catch {
    record = {};
  }

  return {
    ...safeEmpty,
    mystreamHash: validProviderCode(record.mystreamHash),
    streamhgCode: validProviderCode(record.streamhgCode),
    abyssLinks: safeAbyssLinks(record.abyssLinks),
    ...(record.thugtvOptions && typeof record.thugtvOptions === "object" && !Array.isArray(record.thugtvOptions)
      ? { thugtvOptions: record.thugtvOptions }
      : {}),
  };
}
