function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("Provider returned " + response.status);
  return response.json();
}

function normalizeCinemeta(meta, kind) {
  const videos = Array.isArray(meta.videos) ? meta.videos : [];
  const seasons = [...new Set(videos.map((v) => Number(v.season)).filter((n) => Number.isSafeInteger(n) && n > 0))].sort((a,b) => a-b);
  return {
    id: String(meta.id || ""),
    kind,
    title: String(meta.name || "Untitled"),
    overview: String(meta.description || ""),
    poster: meta.poster || null,
    backdrop: meta.background || null,
    releaseDate: String(meta.releaseInfo || ""),
    year: String(meta.releaseInfo || "").match(/\d{4}/)?.[0] || "",
    rating: Number(meta.imdbRating) || 0,
    genres: Array.isArray(meta.genres) ? meta.genres : [],
    runtime: meta.runtime || null,
    status: "",
    seasons: seasons.length,
    episodes: videos.length,
    seasonList: seasons.map((season) => ({ season, title: "Season " + season, episodes: videos.filter((v) => Number(v.season) === season).length, releaseDate: "" })),
    episodeList: videos.slice(0, 200).map((v) => ({
      id: String(v.id || ""),
      title: String(v.title || "Episode"),
      season: Number(v.season) || 1,
      episode: Number(v.episode) || 1,
      releaseDate: String(v.released || ""),
      overview: String(v.overview || ""),
      thumbnail: v.thumbnail || null
    })),
    cast: [],
    source: "Cinemeta"
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed" });
  }
  const kind = String(req.query?.kind || "");
  const id = String(req.query?.id || "").trim();
  if (!["tv", "movie"].includes(kind) || !id || id.length > 120 || !/^[\w.-]+$/.test(id)) {
    return send(res, 400, { error: "A valid media kind and title ID are required." });
  }

  const key = process.env.TMDB_API_KEY;
  if (key && /^\d+$/.test(id)) {
    try {
      const url = new URL("https://api.themoviedb.org/3/" + kind + "/" + encodeURIComponent(id));
      url.searchParams.set("api_key", key);
      url.searchParams.set("append_to_response", "credits,videos");
      const data = await getJson(url.toString());
      const tv = kind === "tv";
      const episodeList = (data.seasons || []).flatMap((season) =>
        Array.from({ length: Math.min(Number(season.episode_count) || 0, 80) }, (_, index) => ({
          season: Number(season.season_number) || 1,
          episode: index + 1,
          title: "Episode " + (index + 1),
          releaseDate: "",
          overview: "",
          thumbnail: null
        }))
      );
      return send(res, 200, {
        id: String(data.id), kind, title: data.name || data.title || "Untitled",
        overview: data.overview || "", poster: data.poster_path ? "https://image.tmdb.org/t/p/w500" + data.poster_path : null,
        backdrop: data.backdrop_path ? "https://image.tmdb.org/t/p/w1280" + data.backdrop_path : null,
        releaseDate: data.first_air_date || data.release_date || "", year: String(data.first_air_date || data.release_date || "").slice(0,4),
        rating: Number(data.vote_average) || 0, genres: (data.genres || []).map((g) => g.name),
        runtime: data.runtime || data.episode_run_time?.[0] || null, status: data.status || "",
        seasons: tv ? (data.number_of_seasons || 0) : 0, episodes: tv ? (data.number_of_episodes || 0) : 0,
        seasonList: (data.seasons || []).map((s) => ({ season: s.season_number, title: s.name, episodes: s.episode_count, poster: s.poster_path ? "https://image.tmdb.org/t/p/w342" + s.poster_path : null, releaseDate: s.air_date || "" })),
        episodeList, cast: (data.credits?.cast || []).slice(0,12).map((c) => ({ name: c.name, character: c.character, photo: c.profile_path ? "https://image.tmdb.org/t/p/w185" + c.profile_path : null })),
        source: "TMDB"
      });
    } catch {}
  }

  try {
    const type = kind === "tv" ? "series" : "movie";
    const data = await getJson("https://v3-cinemeta.strem.io/meta/" + type + "/" + encodeURIComponent(id) + ".json");
    if (!data.meta) return send(res, 404, { error: "Title details were not found." });
    return send(res, 200, normalizeCinemeta(data.meta, kind));
  } catch {
    return send(res, 502, { error: "Title details are temporarily unavailable. Please retry." });
  }
}
