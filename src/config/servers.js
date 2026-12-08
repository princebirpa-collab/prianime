export const PLAYER_SERVERS = [
  {
    key: "roxy",
    label: "Server 4 (Original Language • Fast Streams)",
    host: "https://zxcstream.cc",
    sandbox: null,
    buildUrl: (type, tmdbId, season, episode) =>
      type === "movie"
        ? `https://zxcstream.cc/player/movie/${encodeURIComponent(tmdbId)}?dubLang=en&server=0`
        : `https://zxcstream.cc/player/tv/${encodeURIComponent(tmdbId)}/${season}/${episode}?dubLang=en&server=0`,
  },
  {
    key: "nxsha",
    label: "Server 6 (Hindi • Dual Audio)",
    host: "https://nxsha.space",
    // NXSHA's published iframe example does not require a sandbox attribute.
    // Keep the provider's own scripts/storage permissions intact.
    sandbox: null,
    buildUrl: (type, tmdbId, season, episode) =>
      type === "movie"
        ? `https://nxsha.space/embed/movie/${encodeURIComponent(tmdbId)}?lang=hi&disable_app_ad=true`
        : `https://nxsha.space/embed/tv/${encodeURIComponent(tmdbId)}/${season}/${episode}?lang=hi&disable_app_ad=true`,
  },
];

export function getPlayerUrls(type, tmdbId, season = 1, episode = 1) {
  return PLAYER_SERVERS.map((server) => ({
    ...server,
    url: server.buildUrl(type, tmdbId, season, episode),
  }));
}
