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

export const VIXSRC_ENABLED = false;

export const SERVERS = [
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
];

export function getAvailableServers(ep) {
  if (!ep) return [];

  return SERVERS.filter((server) => {
    if (server.key === "vixsrc") return VIXSRC_ENABLED && Boolean(buildVixSrcUrl(ep));
    if (server.key === "mystream") return Boolean(String(ep.mystreamHash || "").trim());
    if (server.key === "abyss") return Object.values(ep.abyssLinks || {}).some((value) => Boolean(String(value || "").trim()));
    if (server.key === "streamhg") return Boolean(String(ep.streamhgCode || "").trim());
    return true;
  });
}

export function getServerByKey(key) {
  return SERVERS.find((server) => server.key === key) || null;
}
