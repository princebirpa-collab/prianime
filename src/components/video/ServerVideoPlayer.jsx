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
  const serverOptions = ["vidstuck", "zplayer", "anikoto", "videasy", "vidrift", "roxy", "nxsha"];
  const requestedServer = Number.parseInt(searchParams.get("server") || "0", 10);
  const initialServer = Number.isInteger(requestedServer) && requestedServer >= 0 && requestedServer < serverOptions.length
    ? serverOptions[requestedServer] : "vidstuck";
  const [server, setServer] = useState(initialServer);
  useEffect(() => {
    const index = Number.parseInt(searchParams.get("server") || "0", 10);
    if (Number.isInteger(index) && index >= 0 && index < serverOptions.length) {
      setServer(serverOptions[index]);
    }
  }, [searchParams]);
  useEffect(() => {
    const index = serverOptions.indexOf(server);
    if (index >= 0 && searchParams.get("server") !== String(index)) {
      const next = new URLSearchParams(searchParams);
      next.set("server", String(index));
      setSearchParams(next, { replace: true });
    }
  }, [server, searchParams, setSearchParams]);
  const progress = useRef(null);
  const [resume, setResume] = useState(null);

  const switchServer = (next) => {
    if (next === server) return;
    if (next !== "vidstuck" && progress.current?.src === src) setResume(progress.current);
    setServer(next);
    const index = serverOptions.indexOf(next);
    if (index >= 0) {
      const params = new URLSearchParams(searchParams);
      params.set("server", String(index));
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
      <div role="group" aria-label="Playback server" className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs text-muted-foreground">Server</span>
        {[
          { id: "vidstuck", label: "PB1 · VidStuck" },
          { id: "zplayer", label: "PB2 · Z-Player" },
          { id: "anikoto", label: "PB3 · MegaPlay / AniKoto" },
          { id: "videasy", label: "PB4 · Videasy" },
          { id: "vidrift", label: "PB5 · Vidrift" },
          { id: "roxy", label: "PB6 · Server 4" },
          { id: "nxsha", label: "PB7 · Server 6" },
        ].map((item) => (
          <button key={item.id} type="button" aria-pressed={server === item.id} onClick={() => switchServer(item.id)} className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${server === item.id ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:border-primary/60 hover:text-primary"}`}>{item.label}</button>
        ))}
      </div>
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
                : <section className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground" aria-label="Z-Player"><p className="font-semibold text-foreground">Z-Player selected</p><p className="mt-2">This server slot is ready for a verified, authorized video source to be configured.</p></section>}
    </div>
  );
}
