import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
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
  const [serversOpen, setServersOpen] = useState(false);
  const [serverSearch, setServerSearch] = useState("");
  const [focusedIndex, setFocusedIndex] = useState(serverIndex);
  const selectorRef = useRef(null);
  const optionRefs = useRef([]);

  const validId = /^\\d+$/.test(id) && Number(id) > 0;
  const validType = type === "movie" || type === "tv";

  const playerUrl = useMemo(() => {
    if (!validId || !validType) return "";
    return selectedServer.buildUrl(type, id, season, episode);
  }, [validId, validType, selectedServer, type, id, season, episode]);

  useEffect(() => {
    setLoading(true);
  }, [playerUrl]);

  useEffect(() => {
    if (!serversOpen) return undefined;
    const closeOnOutside = (event) => {
      if (!selectorRef.current?.contains(event.target)) setServersOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setServersOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [serversOpen]);

  const updateQuery = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      next.set(key, String(value));
    });
    setSearchParams(next);
  };

  const chooseServer = (index) => {
    updateQuery({ server: index });
    setServersOpen(false);
    setServerSearch("");
  };

  const filteredServers = PLAYER_SERVERS
    .map((server, index) => ({ server, index }))
    .filter(({ server }) => {
      const query = serverSearch.trim().toLowerCase();
      return !query || [server.label, server.key, server.host].filter(Boolean).join(" ").toLowerCase().includes(query);
    });

  const handleListKeyDown = (event) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const currentPosition = filteredServers.findIndex(({ index }) => index === focusedIndex);
    let nextPosition = currentPosition < 0 ? 0 : currentPosition;
    if (event.key === "ArrowDown") nextPosition = Math.min(filteredServers.length - 1, nextPosition + 1);
    if (event.key === "ArrowUp") nextPosition = Math.max(0, nextPosition - 1);
    if (event.key === "Home") nextPosition = 0;
    if (event.key === "End") nextPosition = filteredServers.length - 1;
    const next = filteredServers[nextPosition];
    if (next) {
      setFocusedIndex(next.index);
      optionRefs.current[next.index]?.focus();
    }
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

        <section ref={selectorRef} className="relative mt-6">
          <div className="flex min-h-12 items-center gap-3 border-y border-white/10 py-2">
            <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-[0.2em] text-white/45 sm:block">Server</span>
            <div className="flex min-w-0 flex-1 snap-x items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setServersOpen(true)}
                className="shrink-0 snap-start rounded-full border border-red-400/60 bg-gradient-to-r from-red-950 via-red-900/80 to-zinc-950 px-4 py-2 text-xs font-bold text-white shadow-[0_0_18px_rgba(220,38,38,0.25)] ring-1 ring-red-400/20 transition hover:shadow-[0_0_24px_rgba(220,38,38,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                aria-label={`Selected server: ${selectedServer.label}. Open all servers`}
              >
                <span className="block max-w-[190px] truncate">{selectedServer.label}</span>
              </button>
              {PLAYER_SERVERS.slice(0, 3).map((server, index) => (
                index !== serverIndex && (
                  <button
                    key={server.key}
                    type="button"
                    onClick={() => chooseServer(index)}
                    className="shrink-0 snap-start rounded-full border border-white/10 bg-white/[0.035] px-3.5 py-2 text-xs font-medium text-white/65 transition hover:border-red-400/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                  >
                    {server.label}
                    {index === 0 && <span className="ml-2 rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-white/55">Main</span>}
                  </button>
                )
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setFocusedIndex(serverIndex);
                setServersOpen((open) => !open);
              }}
              aria-expanded={serversOpen}
              aria-controls="player-server-list"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-[11px] font-semibold text-white/85 transition hover:border-red-400/60 hover:bg-red-950/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              <span>All Servers ({PLAYER_SERVERS.length})</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${serversOpen ? "rotate-180" : ""}`} />
            </button>
          </div>

          {serversOpen && (
            <>
              <button type="button" aria-label="Close server picker" onClick={() => setServersOpen(false)} className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] sm:hidden" />
              <div
                id="player-server-list"
                className="fixed inset-x-0 bottom-0 z-50 max-h-[78vh] overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0b0b0e] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-18px_60px_rgba(0,0,0,0.7)] animate-in slide-in-from-bottom-4 duration-200 sm:absolute sm:inset-x-0 sm:bottom-auto sm:top-full sm:mt-3 sm:max-h-[min(70vh,560px)] sm:rounded-xl sm:p-5"
                role="dialog"
                aria-modal="true"
                aria-label="Choose a server"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-red-400">Playback sources</p>
                    <h3 className="mt-1 text-base font-semibold text-white">All Servers <span className="text-white/40">({PLAYER_SERVERS.length})</span></h3>
                  </div>
                  <button type="button" onClick={() => setServersOpen(false)} aria-label="Close server list" className="rounded-full border border-white/10 p-2 text-white/65 hover:border-red-400/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {PLAYER_SERVERS.length > 8 && (
                  <label className="mb-4 flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 focus-within:border-red-400/60">
                    <Search className="h-4 w-4 shrink-0 text-white/35" />
                    <input
                      value={serverSearch}
                      onChange={(event) => setServerSearch(event.target.value)}
                      placeholder="Search servers or quality…"
                      className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                    />
                  </label>
                )}

                <div
                  role="listbox"
                  aria-label="Available servers"
                  onKeyDown={handleListKeyDown}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {filteredServers.map(({ server, index }) => {
                    const active = index === serverIndex;
                    return (
                      <button
                        key={server.key}
                        ref={(node) => { optionRefs.current[index] = node; }}
                        type="button"
                        role="option"
                        aria-selected={active}
                        tabIndex={focusedIndex === index ? 0 : -1}
                        onFocus={() => setFocusedIndex(index)}
                        onClick={() => chooseServer(index)}
                        className={`group flex min-h-[76px] items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${active ? "border-red-500/70 bg-gradient-to-r from-red-950/65 to-zinc-950 shadow-[0_0_22px_rgba(220,38,38,0.16)]" : "border-white/10 bg-white/[0.025] hover:border-white/25 hover:bg-white/[0.055]"}`}
                      >
                        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/40">
                          <span className="h-2 w-2 rounded-full bg-white/35" aria-label="Status unknown" />
                          {active && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-red-500 text-white"><Check className="h-3 w-3" /></span>}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-white">{server.label}</span>
                          <span className="mt-1 block truncate font-mono text-[10px] uppercase tracking-wider text-white/35">{server.key}</span>
                        </span>
                        {active && <span className="rounded-full border border-red-400/30 bg-red-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-red-300">Active</span>}
                        {index === 0 && !active && <span className="rounded-full border border-white/10 px-2 py-1 text-[9px] uppercase tracking-wider text-white/45">Main</span>}
                      </button>
                    );
                  })}
                  {filteredServers.length === 0 && (
                    <p className="col-span-full rounded-lg border border-white/10 px-4 py-8 text-center text-sm text-white/45">No matching servers found.</p>
                  )}
                </div>
                <p className="mt-4 text-[10px] leading-5 text-white/35">Provider availability is not reported by this player. If a source does not load, choose another provider.</p>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
