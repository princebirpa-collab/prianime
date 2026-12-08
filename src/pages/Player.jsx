import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PLAYER_SERVERS } from "@/config/servers";

function positiveInteger(value, fallback = 1) {
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function validServerIndex(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 && parsed < PLAYER_SERVERS.length
    ? parsed
    : 0;
}

export default function Player() {
  const [searchParams, setSearchParams] = useSearchParams();
  const id = (searchParams.get("id") || "").trim();
  const type = (searchParams.get("type") || "movie").toLowerCase();
  const season = positiveInteger(searchParams.get("season"), 1);
  const episode = positiveInteger(searchParams.get("episode"), 1);
  const serverIndex = validServerIndex(searchParams.get("server") ?? "0");
  const selectedServer = PLAYER_SERVERS[serverIndex];
  const [loading, setLoading] = useState(true);

  const validId = /^\d+$/.test(id) && Number(id) > 0;
  const validType = type === "movie" || type === "tv";

  const playerUrl = useMemo(() => {
    if (!validId || !validType) return "";
    return selectedServer.buildUrl(type, id, season, episode);
  }, [validId, validType, selectedServer, type, id, season, episode]);

  useEffect(() => {
    setLoading(true);
  }, [playerUrl]);

  const updateQuery = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      next.set(key, String(value));
    });
    setSearchParams(next);
  };

  if (!validId || !validType) {
    return (
      <main className="grid min-h-screen place-items-center bg-black px-5 text-white">
        <div className="max-w-md text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-400">PRI-ANI-ANIME · PLAYER</p>
          <h1 className="mt-4 text-3xl font-bold">Title not found</h1>
          <p className="mt-3 text-sm leading-6 text-white/55">
            {!validId ? "A valid TMDB title ID is required." : "Unsupported content type. Use movie or tv."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black px-3 py-5 text-white sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-7xl">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-amber-400">PRI-ANI-ANIME</p>
            <h1 className="mt-1 text-lg font-semibold tracking-wide">Now Playing</h1>
          </div>
          <span className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] uppercase tracking-wider text-white/50">
            {type === "tv" ? `Season ${season} · Episode ${episode}` : "Movie"}
          </span>
        </header>

        <section className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/10 bg-black" aria-label="Video player">
          {loading && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-black" role="status" aria-live="polite">
              <div className="text-center">
                <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-amber-400" />
                <p className="mt-3 text-xs text-white/55">Loading provider…</p>
              </div>
            </div>
          )}
          <iframe
            key={selectedServer.key + playerUrl}
            src={playerUrl}
            title={selectedServer.label}
            className="absolute inset-0 h-full w-full border-0"
            allowFullScreen
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            sandbox={selectedServer.sandbox || undefined}
            onLoad={() => setLoading(false)}
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </section>

        {type === "tv" && (
          <section className="mt-5 flex flex-wrap gap-4">
            <label className="block text-xs font-medium text-white/55">
              Season
              <input
                type="number"
                min="1"
                max="999"
                value={season}
                onChange={(event) => updateQuery({ season: positiveInteger(event.target.value, 1) })}
                className="mt-2 block w-24 rounded-md border border-white/15 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-400"
              />
            </label>
            <label className="block text-xs font-medium text-white/55">
              Episode
              <input
                type="number"
                min="1"
                max="9999"
                value={episode}
                onChange={(event) => updateQuery({ episode: positiveInteger(event.target.value, 1) })}
                className="mt-2 block w-24 rounded-md border border-white/15 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-400"
              />
            </label>
          </section>
        )}

        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-white/65">Choose provider</h2>
            <span className="text-[10px] text-white/35">Select a working source</span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {PLAYER_SERVERS.map((server, index) => {
              const active = index === serverIndex;
              return (
                <button
                  key={server.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateQuery({ server: index })}
                  className={`rounded-md border px-4 py-3 text-left text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? "border-amber-400 bg-amber-400 text-black"
                      : "border-white/15 bg-zinc-950 text-white/70 hover:border-amber-400/70 hover:text-white"
                  }`}
                >
                  {server.label}
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-xs leading-5 text-white/40">
            Report not working? Try another server. Playback availability is controlled by the selected provider.
          </p>
        </section>
      </div>
    </main>
  );
}
