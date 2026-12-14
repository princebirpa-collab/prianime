const TMDB_ID_PATTERN = /^[1-9]\d{0,11}$/;

export function isValidMediaTmdbId(value) {
  const id = String(value ?? "").trim();
  return TMDB_ID_PATTERN.test(id) && Number.isSafeInteger(Number(id));
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function buildCinemaOsUrl({ type, tmdbId, season, episode } = {}) {
  if (!isValidMediaTmdbId(tmdbId)) return null;
  const id = String(tmdbId).trim();
  if (type === "movie") return `https://cinemaos.in/watch/movie/${id}`;
  if (type !== "tv") return null;
  const seasonNumber = positiveInteger(season);
  const episodeNumber = positiveInteger(episode);
  if (!seasonNumber || !episodeNumber) return null;
  return `https://cinemaos.in/watch/tv/${id}?season=${seasonNumber}&episode=${episodeNumber}`;
}

export function buildVidriftExactUrl({ type, tmdbId, season, episode } = {}) {
  if (!isValidMediaTmdbId(tmdbId)) return null;
  const id = String(tmdbId).trim();
  if (type === "movie") return `https://embed.vidrift.net/embed/movie/${id}`;
  if (type !== "tv") return null;
  const seasonNumber = positiveInteger(season);
  const episodeNumber = positiveInteger(episode);
  if (!seasonNumber || !episodeNumber) return null;
  return `https://embed.vidrift.net/embed/tv/${id}/${seasonNumber}/${episodeNumber}`;
}

export function buildMediaProviderUrls(input) {
  const cinemaos = buildCinemaOsUrl(input);
  const vidrift = buildVidriftExactUrl(input);
  return cinemaos && vidrift ? { cinemaos, vidrift } : null;
}
