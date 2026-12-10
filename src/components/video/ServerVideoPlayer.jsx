import { useEffect, useMemo, useRef, useState } from "react";
import VidstuckPlayer from "@/components/video/VidstuckPlayer";
import AnikotoBackup from "@/components/video/AnikotoBackup";
import EmbedIframe from "@/components/video/EmbedIframe";
import { parseVidstuckUrl } from "@/components/video/vidstuckUrls";
import { getPlayerUrls } from "@/config/servers";
import { useSearchParams } from "react-router-dom";

function buildVideasyUrl(source, episodePicker = false) {
  const id = String(source?.tmdbId || "").trim();
  if (!/^(\d+|tt\d+)$/.test(id)) return "";
  if (source.mediaType === "tv") {
    if (episodePicker) return `https://player.videasy.ws/embed/tv/${encodeURIComponent(id)}`;
    const season = Number(source.season);
    const episode = Number(source.episode);
    if (!Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode < 1) return "";
    return `https://player.videasy.ws/embed/tv/${encodeURIComponent(id)}/${season}/${episode}`;
  }
  if (source.mediaType === "movie") return `https://player.videasy.ws/embed/movie/${encodeURIComponent(id)}`;
  return "";
}

function buildVidriftUrl(source, title, animeId) {
  const tmdbId = String(source?.tmdbId || "").trim();
  const episode = Number(source?.episode);
  const season = Number(source?.season);
  const anilistId = String(animeId || "").trim();

  let path = "";
  if (source?.mediaType === "movie") {
    if (!/^\d+$/.test(tmdbId)) return "";
    path = `/embed/movie/${encodeURIComponent(tmdbId)}`;
  } else if (source?.mediaType === "tv") {
    // Vidrift's AniList route does not require a TMDB ID.
    const anilistEpisode = episode - Number(source.episodeOffset || 0);
    if (/^[1-9]\d{0,8}$/.test(anilistId) && Number.isInteger(anilistEpisode) && anilistEpisode >= 1) {
      path = `/embed/anilist/${encodeURIComponent(anilistId)}/${anilistEpisode}`;
    } else if (/^\d+$/.test(tmdbId) && Number.isInteger(season) && season >= 0 && Number.isInteger(episode) && episode >= 1) {
      path = `/embed/tv/${encodeURIComponent(tmdbId)}/${season}/${episode}`;
    }
  }
  if (!path) return "";

  const url = new URL(path, "https://embed.vidrift.net");
  if (title) url.searchParams.set("title", title);
  url.searchParams.set("brand", "PRI-ANIME");
  url.searchParams.set("brandColor", "dc2626");
  url.searchParams.set("exit", "1");
  return url.href;
}

function ConfiguredEmbedPanel({ server, source, title }) {
  const [loading, setLoading] = useState(true);
  const type = source.mediaType === "tv" ? "tv" : "movie";
  const url = server.buildUrl(type, source.tmdbId, source.season || 1, source.episode || 1);
  useEffect(() => setLoading(true), [url]);
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card/40 p-3 sm:p-4" aria-label={server.label}>
      <p className="text-sm font-semibold text-foreground">{server.label}</p>
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
        {loading && <div className="absolute inset-0 z-10 grid place-items-center bg-black text-xs text-white/60">Loading provider…</div>}
        <iframe key={url} src={url} title={server.label + " — " + (title || "Anime")} className="absolute inset-0 h-full w-full border-0" allowFullScreen allow="autoplay; encrypted-media; fullscreen; picture-in-picture" {...(server.sandbox ? { sandbox: server.sandbox } : {})} onLoad={() => setLoading(false)} referrerPolicy="strict-origin-when-cross-origin" />
      </div>
      <p className="text-[10px] text-muted-foreground">If this provider does not work, select another provider above.</p>
    </section>
  );
}

function VidriftPanel({ source, title, animeId, startAt = 0, onProgress, onEpisodeChange }) {
  const frameRef = useRef(null);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [playbackConfirmed, setPlaybackConfirmed] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const url = useMemo(() => buildVidriftUrl(source, title, animeId), [source, title, animeId]);

  useEffect(() => {
    setFrameLoaded(false);
    setPlaybackConfirmed(false);
    setLoadTimedOut(false);
    const timer = window.setTimeout(() => setLoadTimedOut(true), 20000);
    return () => window.clearTimeout(timer);
  }, [url, attempt]);
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== "https://embed.vidrift.net" || !event.data || typeof event.data !== "object") return;
      const data = event.data;
      if (data.type === "vidrift:episode") {
        const nextSeason = Number(data.season);
        const nextEpisode = Number(data.episode);
        if (Number.isInteger(nextSeason) && nextSeason >= 0 && Number.isInteger(nextEpisode) && nextEpisode >= 1) {
          onEpisodeChange?.(nextSeason, nextEpisode);
        }
      }
      if (data.type === "vidrift:state") {
        const position = Number(data.currentTime);
        const duration = Number(data.duration);
        if (Number.isFinite(position) && Number.isFinite(duration) && duration > 0 && position > 0) {
          setPlaybackConfirmed(true);
          setLoadTimedOut(false);
        }
        const nextSeason = Number(data.season);
        const nextEpisode = Number(data.episode);
        if (Number.isInteger(nextSeason) && nextSeason >= 0 && Number.isInteger(nextEpisode) && nextEpisode >= 1) {
          onEpisodeChange?.(nextSeason, nextEpisode);
        }
      }
      if (data.type === "vidrift:progress" || data.type === "vidrift:paused") {
        const position = Number(data.currentTime);
        const duration = Number(data.duration);
        if (data.type === "vidrift:progress" && Number.isFinite(position) && Number.isFinite(duration) && duration > 0) {
          setPlaybackConfirmed(true);
          setLoadTimedOut(false);
        }
        if (Number.isFinite(position) && Number.isFinite(duration) && duration > 0) {
          onProgress?.(position, duration, {
            season: Number.isInteger(Number(data.season)) ? Number(data.season) : source.season,
            episode: Number.isInteger(Number(data.episode)) && Number(data.episode) > 0 ? Number(data.episode) : source.episode,
          });
        }
      }
      if (data.type === "vidrift:unpaused") {
        setLoadTimedOut(false);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onProgress, onEpisodeChange, source.season, source.episode]);

  const handleLoad = () => {
    frameRef.current?.contentWindow?.postMessage({ type: "vidrift:get-state" }, "https://embed.vidrift.net");
    if (startAt > 0) {
      frameRef.current?.contentWindow?.postMessage(
        { type: "vidrift:resume", currentTime: startAt },
        "https://embed.vidrift.net"
      );
    }
  };

  if (!url) return <div className="grid aspect-video place-items-center rounded-xl border border-border bg-background p-5 text-center text-sm text-muted-foreground">Vidrift needs a valid TMDB movie or TV ID for this title.</div>;
  return (
    <section className="space-y-3 rounded-2xl border border-border/60 bg-card/40 p-3 sm:p-4" aria-label="Vidrift alternate player">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-foreground">Vidrift · Alternate player</p>
          <p className="mt-1 text-xs text-muted-foreground">{title || "Selected title"} · {source.mediaType === "tv" ? `Season ${source.season} · Episode ${source.episode}` : "Movie"}</p>
        </div>
        <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-[10px] font-semibold text-primary">Responsive 16:9</span>
      </div>
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border/60 bg-black">
        <iframe
          ref={frameRef}
          key={attempt}
          src={url}
          title={`Vidrift player for ${title || "selected title"}`}
          className="absolute inset-0 h-full w-full border-0"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => { setFrameLoaded(true); handleLoad(); }}
          onError={() => setLoadTimedOut(true)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-live="polite" className={`text-xs ${playbackConfirmed ? "text-emerald-400" : loadTimedOut ? "text-amber-400" : "text-muted-foreground"}`}>
          {playbackConfirmed ? "Playback confirmed · live progress received" : loadTimedOut ? "Player frame loaded, but video playback is not confirmed. Try reload or another server." : frameLoaded ? "Player loaded · waiting for video stream…" : "Loading Vidrift player…"}
        </p>
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => setAttempt((value) => value + 1)} className="text-xs text-muted-foreground hover:text-primary">Reload</button>
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-muted-foreground hover:text-primary">Open Vidrift directly ↗</a>
        </div>
      </div>
    </section>
  );
}

function VideasyPanel({ source, title }) {
  // Anime catalogues and TMDB sometimes number seasons differently. Start
  // with Videasy's documented built-in episode selector, then let the viewer
  // switch to the app-selected season/episode route when it matches.
  const [episodePicker, setEpisodePicker] = useState(source?.mediaType === "tv");
  const url = buildVideasyUrl(source, episodePicker);
  return (
    <section className="space-y-3 rounded-2xl border border-border/60 bg-card/40 p-3 sm:p-4" aria-label="Videasy alternate player">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-foreground">Videasy · Alternate player</p>
          <p className="mt-1 text-xs text-muted-foreground">{title || "Selected anime"} · {source.mediaType === "tv" ? `Season ${source.season} · Episode ${source.episode}` : "Movie"}</p>
        </div>
        <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-[10px] font-semibold text-primary">Separate player</span>
      </div>
      {source?.mediaType === "tv" && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Videasy episode mode">
          <button type="button" aria-pressed={episodePicker} onClick={() => setEpisodePicker(true)} className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${episodePicker ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground hover:border-primary/60"}`}>Browse episodes</button>
          <button type="button" aria-pressed={!episodePicker} onClick={() => setEpisodePicker(false)} className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${!episodePicker ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground hover:border-primary/60"}`}>Use selected episode</button>
        </div>
      )}
      {url ? (
        <EmbedIframe key={url} src={url} title={`Videasy player for ${title || "selected anime"}`} />
      ) : (
        <div className="grid aspect-video place-items-center rounded-xl border border-border bg-background p-5 text-center">
          <div className="max-w-md">
            <p className="font-semibold text-foreground">Videasy needs a matched TMDB / IMDb ID</p>
            <p className="mt-2 text-sm text-muted-foreground">This title does not currently have the ID and media type required to build its movie or episode embed.</p>
          </div>
        </div>
      )}
      <p className="text-[10px] text-muted-foreground">Responsive 16:9 · {episodePicker && source?.mediaType === "tv" ? "Select the episode in Videasy if catalogue season numbering differs" : "Follows the selected season and episode"}</p>
    </section>
  );
}

export default function ServerVideoPlayer({ src, title, animeId, startAt = 0, onProgress, onEpisodeChange, match, season = 1, episode = 1 }) {
  const parsedSource = parseVidstuckUrl(src);
  // Use the same TMDB match already used to construct the working VidStuck URL.
  // This avoids requiring a second title lookup for Videasy.
  const source = parsedSource || (match?.tmdbId ? {
    tmdbId: match.tmdbId,
    mediaType: match.mediaType,
    season,
    episode,
  } : null);
  const videasySource = source ? { ...source, season, episode, episodeOffset: match?.episodeOffset ?? source.episodeOffset ?? 0 } : null;
  const [searchParams, setSearchParams] = useSearchParams();
  // Keep provider identity stable in URLs. Older releases stored numeric
  // positions with Z-Player in slot 2; decode those links using that original
  // order so saved AniKoto/Videasy/Vidrift/Roxy/NXSHA choices are not shifted.
  const serverOptions = ["vidstuck", "anikoto", "videasy", "vidrift", "roxy", "nxsha"];
  const legacyServerOptions = ["vidstuck", "zplayer", "anikoto", "videasy", "vidrift", "roxy", "nxsha"];
  const requestedServer = searchParams.get("server") || "vidstuck";
  const legacyIndex = /^\d+$/.test(requestedServer) ? Number(requestedServer) : -1;
  const initialServer = serverOptions.includes(requestedServer)
    ? requestedServer
    : legacyIndex >= 0 && legacyIndex < legacyServerOptions.length
      ? (legacyServerOptions[legacyIndex] === "zplayer" ? "vidstuck" : legacyServerOptions[legacyIndex])
      : "vidstuck";
  const [server, setServer] = useState(initialServer);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [focusedServer, setFocusedServer] = useState(initialServer);
  const pickerRef = useRef(null);
  const pickerOptions = useRef([]);
  useEffect(() => {
    if (!pickerOpen) return undefined;
    const outside = (event) => { if (!pickerRef.current?.contains(event.target)) setPickerOpen(false); };
    const escape = (event) => { if (event.key === "Escape") setPickerOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [pickerOpen]);
  const serverItems = [
    { id: "vidstuck", label: "VidStuck", sublabel: "Primary player", badge: "PB1" },
    { id: "anikoto", label: "MegaPlay / AniKoto", sublabel: "Anime catalogue", badge: "PB3" },
    { id: "videasy", label: "Videasy", sublabel: "Alternate embed", badge: "PB4" },
    { id: "vidrift", label: "Vidrift", sublabel: "Alternate embed", badge: "PB5" },
    { id: "roxy", label: "Server 4", sublabel: "Original language", badge: "PB6" },
    { id: "nxsha", label: "Server 6", sublabel: "Hindi · Dual audio", badge: "PB7" },
  ];
  const filteredServerItems = serverItems.filter((item) => [item.label, item.sublabel, item.badge].join(" ").toLowerCase().includes(pickerSearch.trim().toLowerCase()));
  const handlePickerKeys = (event) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = filteredServerItems.findIndex((item) => item.id === focusedServer);
    let next = current < 0 ? 0 : current;
    if (event.key === "ArrowDown") next = Math.min(filteredServerItems.length - 1, next + 1);
    if (event.key === "ArrowUp") next = Math.max(0, next - 1);
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = filteredServerItems.length - 1;
    const item = filteredServerItems[next];
    if (item) { setFocusedServer(item.id); pickerOptions.current[item.id]?.focus(); }
  };

  useEffect(() => {
    const requested = searchParams.get("server") || "vidstuck";
    const legacyIndex = /^\d+$/.test(requested) ? Number(requested) : -1;
    const resolved = serverOptions.includes(requested)
      ? requested
      : legacyIndex >= 0 && legacyIndex < legacyServerOptions.length
        ? (legacyServerOptions[legacyIndex] === "zplayer" ? "vidstuck" : legacyServerOptions[legacyIndex])
        : "vidstuck";
    setServer(resolved);
    if (requested !== resolved) {
      const next = new URLSearchParams(searchParams);
      next.set("server", resolved);
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const progress = useRef(null);
  const [resume, setResume] = useState(null);

  const switchServer = (next) => {
    if (next === server) return;
    if (next !== "vidstuck" && progress.current?.src === src) setResume(progress.current);
    setServer(next);
    if (serverOptions.includes(next)) {
      const params = new URLSearchParams(searchParams);
      params.set("server", next);
      setSearchParams(params);
    }
  };

  const rememberProgress = (position, duration, detail = {}) => {
    if (source && (detail.season ?? source.season) === source.season && (detail.episode ?? source.episode) === source.episode) {
      progress.current = { src, position };
    }
    onProgress?.(position, duration, detail);
  };

  if (!source) {
    return (
      <div role="alert" className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">This video source could not be opened.</p>
        <p className="mt-1">Choose a valid VidStuck movie or TV episode link, or select a matching source from the anime details. The player has stopped safely instead of crashing.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <section ref={pickerRef} className="relative">
        <div className="flex min-h-12 items-center gap-3 border-y border-border/70 py-2">
          <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground sm:block">Provider</span>
          <div className="flex min-w-0 flex-1 snap-x items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button type="button" onClick={() => { setFocusedServer(server); setPickerOpen(true); }} className="shrink-0 snap-start rounded-full border border-red-500/60 bg-gradient-to-r from-red-950 via-red-900/70 to-background px-4 py-2 text-xs font-bold text-foreground shadow-[0_0_18px_rgba(220,38,38,0.22)] ring-1 ring-red-400/20 transition hover:shadow-[0_0_24px_rgba(220,38,38,0.38)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
              {serverItems.find((item) => item.id === server)?.badge} · {serverItems.find((item) => item.id === server)?.label}
            </button>
            {serverItems.slice(0, 3).map((item) => item.id !== server && <button key={item.id} type="button" onClick={() => switchServer(item.id)} className="shrink-0 snap-start rounded-full border border-border bg-card/70 px-3.5 py-2 text-xs font-medium text-muted-foreground transition hover:border-red-400/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">{item.badge}{item.id === "vidstuck" ? <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 text-[9px] uppercase tracking-wider">Main</span> : ""}</button>)}
          </div>
          <button type="button" onClick={() => { setFocusedServer(server); setPickerOpen((open) => !open); }} aria-expanded={pickerOpen} aria-controls="anime-provider-list" className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card/70 px-3.5 py-2.5 text-[11px] font-semibold text-foreground/85 transition hover:border-red-400/60 hover:bg-red-950/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">All Servers ({serverItems.length})<span className={`transition-transform duration-200 ${pickerOpen ? "rotate-180" : ""}`}>⌄</span></button>
        </div>
        {pickerOpen && <>
          <button type="button" aria-label="Close provider picker" onClick={() => setPickerOpen(false)} className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] sm:hidden" />
          <div id="anime-provider-list" role="dialog" aria-modal="true" aria-label="Choose playback provider" className="fixed inset-0 z-50 m-auto h-fit max-h-[min(92vh,760px)] w-[min(96vw,1280px)] overflow-y-auto rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_90px_rgba(0,0,0,0.8)] sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-red-400">Playback Sources</p><h3 className="mt-1 text-base font-semibold text-white">All Servers <span className="text-white/40">({serverItems.length})</span></h3></div><button type="button" onClick={() => setPickerOpen(false)} aria-label="Close server list" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 text-lg text-white/65 transition hover:border-red-400/50 hover:text-white">×</button></div>
            {serverItems.length > 8 && <label className="mb-4 flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 focus-within:border-red-400/60"><span className="text-white/40">⌕</span><input value={pickerSearch} onChange={(event) => setPickerSearch(event.target.value)} placeholder="Search providers…" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30" /></label>}
            <div role="listbox" aria-label="Available providers" onKeyDown={handlePickerKeys} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filteredServerItems.map((item) => { const active = server === item.id; return <button key={item.id} ref={(node) => { pickerOptions.current[item.id] = node; }} type="button" role="option" aria-selected={active} tabIndex={focusedServer === item.id ? 0 : -1} onFocus={() => setFocusedServer(item.id)} onClick={() => { switchServer(item.id); setPickerOpen(false); setPickerSearch(""); }} className={`group flex min-h-[78px] items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${active ? "border-red-500/75 bg-red-950/25 shadow-[0_0_22px_rgba(220,38,38,0.13)]" : "border-white/10 bg-[#101012] hover:border-white/25 hover:bg-white/[0.045]"}`}><span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-black/45"><span className="h-2 w-2 rounded-full bg-white/35" />{active && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-red-500 text-[10px] text-white">✓</span>}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{item.label}</span><span className="mt-1 flex flex-wrap gap-1.5"><span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-white/45">{item.sublabel}</span><span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-white/45">{item.badge}</span></span></span>{active && <span className="rounded-full border border-red-400/30 bg-red-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-red-300">Active</span>}{item.id === "vidstuck" && !active && <span className="rounded-full border border-white/10 px-2 py-1 text-[9px] uppercase tracking-wider text-white/45">Main</span>}</button>; })}
              {filteredServerItems.length === 0 && <p className="col-span-full rounded-lg border border-white/10 px-4 py-8 text-center text-sm text-white/45">No matching providers found.</p>}
            </div>
            <p className="mt-4 text-[10px] leading-5 text-white/35">Provider status is not exposed by the current player integrations. Select another provider if playback does not load.</p>
          </div>
        </>}
      </section>
      {server === "vidstuck"
        ? <VidstuckPlayer src={src} startAt={resume?.src === src ? resume.position : startAt} onProgress={rememberProgress} />
        : server === "anikoto"
          ? <AnikotoBackup key={src} title={title} season={source.season} episode={source.episode} tmdbId={source.tmdbId} onProgress={rememberProgress} onEpisodeChange={onEpisodeChange} />
          : server === "videasy"
            ? <VideasyPanel source={videasySource} title={title} />
            : server === "vidrift"
              ? <VidriftPanel source={videasySource} title={title} animeId={animeId} startAt={resume?.src === src ? resume.position : startAt} onProgress={rememberProgress} onEpisodeChange={onEpisodeChange} />
              : server === "roxy" || server === "nxsha"
                ? <ConfiguredEmbedPanel server={getPlayerUrls(source.mediaType, source.tmdbId, season, episode)[server === "roxy" ? 0 : 1]} source={videasySource} title={title} />
                : <section className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground" aria-label="Provider unavailable"><p className="font-semibold text-foreground">Provider unavailable</p><p className="mt-2">Choose another configured provider.</p></section>}
    </div>
  );
}
