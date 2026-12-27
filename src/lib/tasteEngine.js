const normalize = (value) => String(value || "").toLowerCase().trim();

export function buildTasteProfile(saved = [], history = []) {
  const sources = [...saved, ...history].filter(Boolean);
  const genreCounts = new Map();
  const titleCounts = new Map();
  for (const item of sources) {
    const title = normalize(item.title || item.display);
    if (title) titleCounts.set(title, (titleCounts.get(title) || 0) + 1);
    for (const genre of Array.isArray(item.genres) ? item.genres : []) {
      const key = normalize(genre);
      if (key) genreCounts.set(key, (genreCounts.get(key) || 0) + 1);
    }
  }
  const genres = [...genreCounts.entries()].sort((a,b) => b[1]-a[1]).map(([genre]) => genre);
  return { hasTaste: sources.length > 0, genres, titles: [...titleCounts.keys()], sourceItems: sources };
}

export function scoreAnimeForTaste(anime, profile) {
  if (!anime || !profile?.hasTaste) return 0;
  const genres = (anime.genres || []).map(normalize);
  const overlap = genres.reduce((score, genre) => score + (profile.genres.includes(genre) ? 3 : 0), 0);
  const title = normalize(anime.display || anime.title);
  const alreadyKnown = profile.titles.includes(title);
  return overlap + (anime.score ? anime.score / 20 : 0) - (alreadyKnown ? 8 : 0);
}

export function rankForTaste(items = [], profile) {
  return [...items].filter(Boolean).sort((a,b) => scoreAnimeForTaste(b, profile) - scoreAnimeForTaste(a, profile));
}
