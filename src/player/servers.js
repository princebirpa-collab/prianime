const buildAutoUrl = (host, path, params = "") => `${host}${path}${params}`;

function buildVixSrcUrl(ep) {
  if (!ep || typeof ep !== "object") return null;

  const id = String(ep.tmdbId ?? "").trim();
  if (!/^[1-9]\d{0,11}$/.test(id)) return null;

  if (ep.type === "movie") {
    return `https://vixsrc.to/movie/${encodeURIComponent(id)}`;
  }

  if (ep.type === "tv") {
    const season = Number(ep.season);
    const episode = Number(ep.episode);
    if (!Number.isSafeInteger(season) || season <= 0) return null;
    if (!Number.isSafeInteger(episode) || episode <= 0) return null;

    return `https://vixsrc.to/tv/${encodeURIComponent(id)}/${encodeURIComponent(String(season))}/${encodeURIComponent(String(episode))}`;
  }

  // VixSrc publishes movie and TV embed routes, not an anime-specific route.
  return null;
}


export function buildVidriftUrl(ep) {
  if (!ep || typeof ep !== "object") return null;
  const episode = Number(ep.episode);
  const season = Number(ep.season);
  const title = String(ep.title || "").trim();
  const params = new URLSearchParams();
  if (title) params.set("title", title);
  params.set("brand", "PRI-ANI-ANIME");
  params.set("brandColor", "#D0A839");
  params.set("watermark", "1");
  params.set("exit", "1");

  let path = "";
  const anilistId = String(ep.anilistId || "").trim();
  if (anilistId && /^[1-9]\d{0,8}$/.test(anilistId) && Number.isSafeInteger(episode) && episode > 0) {
    path = "/embed/anilist/" + encodeURIComponent(anilistId) + "/" + encodeURIComponent(String(episode));
  } else {
    const tmdbId = String(ep.tmdbId || "").trim();
    if (!/^[1-9]\d{0,11}$/.test(tmdbId)) return null;
    if (ep.type === "movie") {
      path = "/embed/movie/" + encodeURIComponent(tmdbId);
    } else if (ep.type === "tv" && Number.isSafeInteger(season) && season > 0 && Number.isSafeInteger(episode) && episode > 0) {
      path = "/embed/tv/" + encodeURIComponent(tmdbId) + "/" + encodeURIComponent(String(season)) + "/" + encodeURIComponent(String(episode));
    } else {
      return null;
    }
  }
  return "https://embed.vidrift.net" + path + "?" + params.toString();
}
function buildThugTvUrl(ep) {
  if (!ep || typeof ep !== "object") return null;
  const rawId = ep.tmdbId ?? ep.tmdb_id ?? ep.id;
  if (typeof rawId !== "string" && typeof rawId !== "number") return null;
  const id = String(rawId).trim();
  if (!/^[1-9]\d{0,11}$/.test(id) || !Number.isSafeInteger(Number(id))) return null;
  if (ep.type !== "movie" && ep.type !== "tv") return null;

  const positive = (value) => {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : 1;
  };
  const season = positive(ep.season);
  const episode = positive(ep.episode);
  const path = ep.type === "movie"
    ? `/movie/${encodeURIComponent(id)}`
    : `/tv/${encodeURIComponent(id)}/${encodeURIComponent(String(season))}/${encodeURIComponent(String(episode))}`;
  const url = new URL(path, "https://embed.thugtv.cc");
  const options = ep.thugtvOptions && typeof ep.thugtvOptions === "object" && !Array.isArray(ep.thugtvOptions)
    ? ep.thugtvOptions
    : {};

  const allowed = {
    color: (value) => /^[a-f0-9]{3}(?:[a-f0-9]{3})?$/i.test(String(value)),
    theme: (value) => ["classic", "glass", "theater", "contrast"].includes(String(value)),
    controls: (value) => ["compact", "standard", "large"].includes(String(value)),
    timeline: (value) => ["slim", "standard", "bold"].includes(String(value)),
    hideAfter: (value) => ["2", "4", "6"].includes(String(value)),
    title: (value) => ["0", "1"].includes(String(value)),
    poster: (value) => ["0", "1"].includes(String(value)),
    t: (value) => String(value).trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0,
    sub: (value) => String(value) === "off" || /^[a-z]{2,3}(?:-[a-z0-9]+)?$/i.test(String(value)),
    audio: (value) => /^[a-z]{2,3}(?:-[a-z0-9]+)?$/i.test(String(value)),
    quality: (value) => ["auto", "1080", "720"].includes(String(value)),
    server: (value) => ["velvet", "falcon", "citadel"].includes(String(value)),
    episodes: (value) => ["0", "1"].includes(String(value)),
    autonext: (value) => ["0", "1"].includes(String(value)),
  };
  for (const [key, validate] of Object.entries(allowed)) {
    const value = options[key];
    if (value === undefined || value === null || String(value).trim() === "") continue;
    if (validate(value)) url.searchParams.set(key, String(value).trim());
  }
  return url.href;
}

export const VIXSRC_ENABLED = false;

export const SERVERS = [
  {
    key: "cinemaos",
    label: "CinemaOS",
    badges: ["Movie", "TV", "CinemaOS"],
    status: "unknown",
    resumeParam: null,
    sandbox: null,
    referrerPolicy: "strict-origin-when-cross-origin",
    allow: "autoplay; fullscreen; picture-in-picture; encrypted-media",
    buildUrl: (ep) => {
      const id = String(ep.tmdbId || "").trim();
      if (!/^[1-9]\\d{0,11}$/.test(id)) return "";
      if (ep.type === "movie") return `https://cinemaos.in/watch/movie/${encodeURIComponent(id)}`;
      if (ep.type === "tv") {
        const season = Number(ep.season);
        const episode = Number(ep.episode);
        if (!Number.isSafeInteger(season) || season <= 0 || !Number.isSafeInteger(episode) || episode <= 0) return "";
        return `https://cinemaos.in/watch/tv/${encodeURIComponent(id)}?season=${season}&episode=${episode}`;
      }
      return "";
    },
  },
  {
    key: "elfura",
    label: "Hindi•English•Multi Language",
    badges: ["Hindi", "English", "Multi"],
    status: "unknown",
    resumeParam: "t",
    sandbox: null,
    buildUrl: (ep) => {
      const path = ep.type === "movie"
        ? `/embed/movie/${encodeURIComponent(ep.tmdbId)}`
        : `/embed/tv/${encodeURIComponent(ep.tmdbId)}/${ep.season}/${ep.episode}`;
      const params = ep.type === "movie"
        ? "?color=ffffff&lang=hi&back=0&postMessage=1"
        : "?color=ffffff&lang=hi&back=0&postMessage=1&episodeSelector=false&autoplayNextEp=false";
      return buildAutoUrl("https://embed.theogpiratebot.to", path, params);
    },
  },
  {
    key: "videasy",
    label: "Videasy",
    badges: ["Movie", "TV"],
    status: "unknown",
    resumeParam: null,
    sandbox: null,
    buildUrl: (ep) => {
      const id = String(ep.tmdbId || "").trim();
      if (!/^[1-9]\d{0,11}$/.test(id)) return "";
      if (ep.type === "movie") {
        return `https://player.videasy.ws/embed/movie/${encodeURIComponent(id)}`;
      }
      if (ep.type === "tv") {
        const season = Number(ep.season);
        const episode = Number(ep.episode);
        if (!Number.isSafeInteger(season) || season < 0 || !Number.isSafeInteger(episode) || episode < 1) return "";
        return `https://player.videasy.ws/embed/tv/${encodeURIComponent(id)}/${season}/${episode}`;
      }
      return "";
    },
  },
  {
    key: "vidstuck",
    label: "Hindi•English•Multi-language Ad Free",
    badges: ["Hindi", "English", "Ad Free"],
    status: "unknown",
    resumeParam: "progress",
    sandbox: null,
    buildUrl: (ep) => {
      const path = ep.type === "movie"
        ? `/embed/movie/${encodeURIComponent(ep.tmdbId)}`
        : `/embed/tv/${encodeURIComponent(ep.tmdbId)}/${ep.season}/${ep.episode}`;
      return buildAutoUrl("https://0vidads.top", path, "?branding=MySite&overlay=true&color=ffffff&dubLang=hi&loading=2&server=orion");
    },
  },
  {
    key: "tgvid",
    label: "Hindi•English•Multi Language",
    badges: ["Hindi", "English", "Multi"],
    status: "unknown",
    resumeParam: "t",
    sandbox: null,
    buildUrl: (ep) => {
      const path = ep.type === "movie"
        ? `/embed/movie/${encodeURIComponent(ep.tmdbId)}`
        : `/embed/tv/${encodeURIComponent(ep.tmdbId)}/${ep.season}/${ep.episode}`;
      const params = ep.type === "movie"
        ? "?color=ffffff&back=true&lang=hi"
        : "?color=ffffff&back=true&lang=hi&episodeSelector=false&autoplayNextEp=false";
      return buildAutoUrl("https://tgvidx.lovable.app", path, params);
    },
  },
  {
    key: "roxy",
    label: "Original Language • Fast Streams",
    badges: ["Original Audio", "Fast"],
    status: "unknown",
    resumeParam: null,
    sandbox: null,
    buildUrl: (ep) => ep.type === "movie"
      ? `https://zxcstream.cc/player/movie/${encodeURIComponent(ep.tmdbId)}?dubLang=en&server=0`
      : `https://zxcstream.cc/player/tv/${encodeURIComponent(ep.tmdbId)}/${ep.season}/${ep.episode}?dubLang=en&server=0`,
  },
  {
    key: "vidfast",
    label: "Original Audio • 4K • Ads",
    badges: ["4K", "Original Audio", "Ads"],
    status: "unknown",
    resumeParam: "startAt",
    sandbox: null,
    buildUrl: (ep) => ep.type === "movie"
      ? `https://vidfast.vc/movie/${encodeURIComponent(ep.tmdbId)}?autoPlay=true`
      : `https://vidfast.vc/tv/${encodeURIComponent(ep.tmdbId)}/${ep.season}/${ep.episode}?autoPlay=true`,
  },
  {
    key: "nxsha",
    label: "Hindi • Dual Audio",
    badges: ["Hindi", "Dual Audio"],
    status: "unknown",
    resumeParam: null,
    sandbox: "allow-scripts allow-same-origin allow-forms allow-presentation",
    buildUrl: (ep) => ep.type === "movie"
      ? `https://nxsha.space/embed/movie/${encodeURIComponent(ep.tmdbId)}?lang=hi&disable_app_ad=true`
      : `https://nxsha.space/embed/tv/${encodeURIComponent(ep.tmdbId)}/${ep.season}/${ep.episode}?lang=hi&disable_app_ad=true`,
  },
  {
    key: "mystream",
    label: "MyStream",
    badges: ["Manual ID"],
    status: "unknown",
    resumeParam: null,
    sandbox: null,
    buildUrl: (ep) => ep.mystreamHash ? `https://ravok.buzz/video/${encodeURIComponent(ep.mystreamHash)}` : "",
  },
  {
    key: "abyss",
    label: "Abyss (Multi-Language)",
    badges: ["Multi-language", "Manual ID"],
    status: "unknown",
    resumeParam: null,
    sandbox: null,
    buildUrl: (ep) => {
      const entries = Object.entries(ep.abyssLinks || {}).filter(([, code]) => String(code || "").trim());
      if (!entries.length) return "";
      const payload = entries.map(([language, code]) => ({
        language,
        link: `https://player.abyssplayer.com/${encodeURIComponent(String(code).trim())}`,
      }));
      const encoded = window.btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      return `${window.location.origin}/player.php?data=${encodeURIComponent(encoded)}`;
    },
  },
  {
    key: "streamhg",
    label: "StreamHG",
    badges: ["Manual ID"],
    status: "unknown",
    resumeParam: null,
    sandbox: null,
    buildUrl: (ep) => ep.streamhgCode ? `https://cybervynx.com/e/${encodeURIComponent(ep.streamhgCode)}` : "",
  },
  {
    key: "vixsrc",
    label: "VixSrc",
    type: "iframe",
    badges: [],
    status: "disabled",
    resumeParam: "startAt",
    sandbox: null,
    disabledReason:
      "Disabled until a licensed test asset and provider authorization are verified.",
    buildUrl: buildVixSrcUrl,
  },
  {
    key: "thugtv",
    label: "ThugTV",
    badges: ["Movie", "TV"],
    status: "unknown",
    resumeParam: "t",
    sandbox: null,
    referrerPolicy: "origin",
    allow: "autoplay; fullscreen; picture-in-picture; encrypted-media",
    buildUrl: buildThugTvUrl,
  },
  {
    key: "vidrift",
    label: "Vidrift",
    badges: ["Movie", "TV", "AniList", "Premium"],
    status: "unknown",
    resumeParam: null,
    sandbox: null,
    referrerPolicy: "origin",
    allow: "autoplay; fullscreen",
    buildUrl: buildVidriftUrl,
  },
];

function validPositiveInteger(value) {
  if (typeof value !== "string" && typeof value !== "number") return 0;
  const text = String(value).trim();
  if (!/^[1-9]\d{0,11}$/.test(text)) return 0;
  const number = Number(text);
  return Number.isSafeInteger(number) && number > 0 ? number : 0;
}

function safeBuildUrl(server, episode) {
  try {
    if (!server || typeof server.buildUrl !== "function") return "";
    const value = server.buildUrl(episode);
    return typeof value === "string" && value.trim() ? value.trim() : "";
  } catch {
    return "";
  }
}

export function getAvailableServers(ep) {
  if (!ep || typeof ep !== "object" || Array.isArray(ep)) return [];

  const type = ep.type === "movie" || ep.type === "tv" ? ep.type : "";
  if (!type) return [];

  const rawTmdbId = ep.tmdbId ?? ep.tmdb_id ?? ep.id;
  const tmdbId = validPositiveInteger(rawTmdbId);
  const season = type === "tv" ? validPositiveInteger(ep.season) : 0;
  const episode = type === "tv" ? validPositiveInteger(ep.episode) : 0;

  // For AniList-only anime routes, show the full legacy server roster in the selector.
  // Keep providers requiring TMDB IDs visibly unavailable until a verified mapping exists;
  // never pass AniList/MAL/Kitsu IDs into TMDB-based embed URLs.
  if (!tmdbId) {
    const anilistId = validPositiveInteger(ep.anilistId ?? ep.anilist);
    if (!anilistId || type !== "tv" || !season || !episode) return [];
    const directAnimeEpisode = { ...ep, type, anilistId: String(anilistId), season, episode };
    return SERVERS.map((server) => {
      if (server.key === "vidrift" && Boolean(safeBuildUrl(server, directAnimeEpisode))) {
        return { ...server, status: "unknown", availabilityReason: "" };
      }
      if (server.key === "vixsrc") {
        return { ...server, status: "disabled", availabilityReason: "Disabled pending provider authorization and safe test verification." };
      }
      if (["mystream", "abyss", "streamhg"].includes(server.key)) {
        return { ...server, status: "disabled", availabilityReason: "Needs a title/episode-specific provider ID or source link." };
      }
      return { ...server, status: "disabled", availabilityReason: "Needs a verified TMDB ID mapping for this anime title." };
    });
  }

  // A TV source is episode-specific. Never silently substitute season 1 / episode 1.
  if (type === "tv" && (!season || !episode)) return [];

  const normalized = {
    ...ep,
    type,
    tmdbId: String(tmdbId),
    season,
    episode,
  };

  return SERVERS.filter((server) => {
    if (server.status === "disabled" || server.status === "offline") return false;
    if (server.key === "vixsrc") return VIXSRC_ENABLED && Boolean(safeBuildUrl(server, normalized));
    if (server.key === "mystream") {
      return typeof ep.mystreamHash === "string" && Boolean(ep.mystreamHash.trim()) &&
        !/^YOUR_/i.test(ep.mystreamHash.trim()) && Boolean(safeBuildUrl(server, normalized));
    }
    if (server.key === "abyss") {
      const links = ep.abyssLinks && typeof ep.abyssLinks === "object" && !Array.isArray(ep.abyssLinks)
        ? Object.values(ep.abyssLinks)
        : [];
      const hasRealLink = links.some((value) =>
        (typeof value === "string" || typeof value === "number") &&
        String(value).trim() && !/^YOUR_/i.test(String(value).trim())
      );
      return hasRealLink && Boolean(safeBuildUrl(server, normalized));
    }
    if (server.key === "streamhg") {
      return typeof ep.streamhgCode === "string" && Boolean(ep.streamhgCode.trim()) &&
        !/^YOUR_/i.test(ep.streamhgCode.trim()) && Boolean(safeBuildUrl(server, normalized));
    }
    return Boolean(safeBuildUrl(server, normalized));
  });
}

export function getServerByKey(key) {
  return SERVERS.find((server) => server.key === key) || null;
}
