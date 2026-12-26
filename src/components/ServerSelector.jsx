import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export default function ServerSelector({ servers = [], activeKey, onSelect, mainKey = "elfura", openRequest = 0 }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [focusedKey, setFocusedKey] = useState(activeKey);
  const rootRef = useRef(null);
  const optionRefs = useRef({});

  const active = servers.find((server) => server.key === activeKey) || servers[0];
  const main = servers.find((server) => server.key === mainKey);
  const visibleChips = useMemo(() => {
    const others = servers.filter((server) => server.key !== activeKey && server.key !== mainKey);
    return [main && main.key !== activeKey ? main : null, ...others].filter(Boolean).slice(0, 2);
  }, [servers, activeKey, mainKey]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return servers;
    return servers.filter((server) =>
      [server.label, server.key, ...(server.badges || [])].join(" ").toLowerCase().includes(needle)
    );
  }, [servers, query]);

  useEffect(() => {
    if (openRequest > 0) setOpen(true);
  }, [openRequest]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const handleKeys = (event) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = filtered.findIndex((server) => server.key === focusedKey);
    let next = current < 0 ? 0 : current;
    if (event.key === "ArrowDown") next = Math.min(filtered.length - 1, next + 1);
    if (event.key === "ArrowUp") next = Math.max(0, next - 1);
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = filtered.length - 1;
    const item = filtered[next];
    if (item) {
      setFocusedKey(item.key);
      optionRefs.current[item.key]?.focus();
    }
  };

  if (!active) {
    return (
      <section ref={rootRef} className="relative mt-5">
        <div className="flex min-h-12 min-w-0 items-center justify-between gap-2 border-y border-white/10 py-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Server</span>
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls="player-server-options" className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3 py-2.5 text-[11px] font-semibold text-white/85">
            All Servers (0)
            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
        {open && (
          <div id="player-server-options" role="region" aria-label="Server availability" className="rounded-xl border border-white/10 bg-[#09090b] px-4 py-6 text-center">
            <p className="text-sm font-semibold text-white/75">No matching servers found</p>
            <p className="mt-2 text-xs leading-5 text-white/40">This title needs a valid TMDB movie ID or a valid TV season and episode. Anime catalogue IDs and provider-specific IDs are not treated as TMDB IDs.</p>
          </div>
        )}
      </section>
    );
  }

  return (
    <section ref={rootRef} className="relative mt-5">
      <div className="flex min-h-12 min-w-0 items-center gap-2 border-y border-white/10 py-2">
        <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-[0.2em] text-white/45 sm:block">Server</span>
        <div className="flex min-w-0 flex-1 snap-x items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button type="button" onClick={() => { setFocusedKey(active.key); setOpen(true); }} className="max-w-[52vw] shrink-0 snap-start truncate rounded-full border border-red-500/60 bg-gradient-to-r from-red-950 via-red-900/70 to-zinc-950 px-4 py-2 text-xs font-bold text-white shadow-[0_0_18px_rgba(220,38,38,0.24)] ring-1 ring-red-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
            {active.label}
          </button>
          {visibleChips.map((server) => (
            <button key={server.key} type="button" onClick={() => onSelect(server.key)} className="shrink-0 snap-start rounded-full border border-white/10 bg-white/[0.035] px-3.5 py-2 text-xs font-medium text-white/65 transition hover:border-red-400/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
              {server.label}
              {server.key === mainKey && <span className="ml-2 rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-white/55">Main</span>}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => { setFocusedKey(active.key); setOpen((value) => !value); }} aria-expanded={open} aria-controls="player-server-options" className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3 py-2.5 text-[11px] font-semibold text-white/85 transition hover:border-red-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
          All Servers ({servers.length})
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <>
          <button type="button" aria-label="Close server panel" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/75 backdrop-blur-[3px]" />
          <div id="player-server-options" role="dialog" aria-modal="true" aria-label="Choose a server" className="fixed inset-0 z-50 m-auto h-fit max-h-[min(92vh,760px)] w-[min(96vw,1280px)] overflow-y-auto rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_90px_rgba(0,0,0,.8)] sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-red-400">Playback sources</p><h3 className="mt-1 text-base font-semibold text-white">All Servers <span className="text-white/40">({servers.length})</span></h3></div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close server list" className="rounded-full border border-white/10 p-2 text-white/65 hover:border-red-400/50"><X className="h-4 w-4" /></button>
            </div>
            {servers.length > 8 && <label className="mb-4 flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 focus-within:border-red-400/60"><Search className="h-4 w-4 text-white/35" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search server or badge…" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30" /></label>}
            <div role="listbox" aria-label="Available servers" onKeyDown={handleKeys} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((server) => {
                const selected = server.key === activeKey;
                return <button key={server.key} ref={(node) => { optionRefs.current[server.key] = node; }} type="button" role="option" aria-selected={selected} aria-disabled={server.status === "offline" || server.status === "disabled"} disabled={server.status === "offline" || server.status === "disabled"} tabIndex={server.status === "offline" || server.status === "disabled" ? -1 : focusedKey === server.key ? 0 : -1} onFocus={() => setFocusedKey(server.key)} onClick={() => { if (server.status === "offline" || server.status === "disabled") return; onSelect(server.key); setOpen(false); setQuery(""); }} className={`group flex min-h-[78px] items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${(server.status === "offline" || server.status === "disabled") ? "cursor-not-allowed border-white/5 bg-white/[.01] opacity-40" : selected ? "border-red-500/70 bg-red-950/25 shadow-[0_0_22px_rgba(220,38,38,.13)]" : "border-white/10 bg-[#101012] hover:border-white/25 hover:bg-white/[.045]"}`}>
                  <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/40"><span className={`h-2 w-2 rounded-full ${server.status === "online" ? "bg-emerald-400" : server.status === "offline" ? "bg-red-500" : "bg-white/35"}`} aria-label={server.status || "Status unknown"} />{selected && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-red-500 text-white"><Check className="h-3 w-3" /></span>}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{server.label}</span><span className="mt-1 flex flex-wrap gap-1">{(server.badges || []).map((badge) => <span key={badge} className="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-white/45">{badge}</span>)}</span></span>
                  {server.status === "offline" && <span className="rounded-full border border-red-400/20 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-red-300">Offline</span>}{server.status === "disabled" && <span title={server.availabilityReason || server.disabledReason || "Not available for this title"} className="rounded-full border border-amber-400/20 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-200/70">ID mapping needed</span>}{selected && <span className="rounded-full border border-red-400/30 bg-red-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-red-300">Active</span>}
                  {server.key === mainKey && !selected && <span className="rounded-full border border-white/10 px-2 py-1 text-[9px] uppercase tracking-wider text-white/45">Main</span>}
                </button>;
              })}
              {filtered.length === 0 && <p className="col-span-full rounded-lg border border-white/10 px-4 py-8 text-center text-sm text-white/45">No matching servers found.</p>}
            </div>
            <p className="mt-4 text-[10px] leading-5 text-white/35">Full server roster is shown. Providers marked ID mapping needed require verified title/episode IDs or provider links; provider playback status is not guaranteed.</p>
          </div>
        </>
      )}
    </section>
  );
}
