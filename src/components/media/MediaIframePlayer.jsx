import { useEffect, useRef, useState } from "react";
import { buildMediaProviderUrls } from "@/player/mediaProviders";

const FALLBACK_AFTER_MS = 15000;

export default function MediaIframePlayer({
  type,
  tmdbId,
  season,
  episode,
  title,
  onClose,
  onOpenFullPlayer,
}) {
  const urls = buildMediaProviderUrls({ type, tmdbId, season, episode });
  const [activeProvider, setActiveProvider] = useState("cinemaos");
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [status, setStatus] = useState("Loading CinemaOS…");
  const iframeRef = useRef(null);
  const fallbackTimerRef = useRef(null);

  useEffect(() => {
    if (activeProvider !== "cinemaos" || fallbackUsed) return undefined;
    fallbackTimerRef.current = window.setTimeout(() => {
      setFallbackUsed(true);
      setActiveProvider("vidrift");
      setStatus("CinemaOS did not load in 15 seconds · switched to VidRift");
    }, FALLBACK_AFTER_MS);
    return () => {
      if (fallbackTimerRef.current) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };
  }, [activeProvider, fallbackUsed, type, tmdbId, season, episode]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== "https://embed.vidrift.net") return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (activeProvider !== "vidrift") return;
      const data = event.data;
      if (!data || typeof data !== "object") return;

      if (data.type === "vidrift:wont-play") {
        setStatus("VidRift: this title won't play right now.");
        return;
      }

      if (data.type === "vidrift:progress") {
        const { currentTime, duration } = data;
        if (
          Number.isFinite(currentTime) &&
          Number.isFinite(duration) &&
          duration > 0 &&
          currentTime >= 0 &&
          currentTime <= duration
        ) {
          setStatus(`VidRift · ${Math.floor(currentTime)}s / ${Math.floor(duration)}s`);
        }
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [activeProvider]);

  const selectProvider = (provider) => {
    if (!urls?.[provider]) return;
    if (fallbackTimerRef.current) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setActiveProvider(provider);
    setStatus(`Loading ${provider === "cinemaos" ? "CinemaOS" : "VidRift"}…`);
  };

  const handleFrameLoad = () => {
    if (fallbackTimerRef.current) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setStatus(`${activeProvider === "cinemaos" ? "CinemaOS" : "VidRift"} loaded`);
  };

  if (!urls) {
    return <p role="alert" className="rounded-lg border border-[#E5435E]/30 p-4 text-sm text-white/70">A valid TMDB ID and valid TV season/episode are required.</p>;
  }

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-[10px] uppercase tracking-[.25em] text-[#D0A839]">Now playing</p>
        <h2 className="mt-1 text-xl font-semibold">{title}{type === "tv" ? ` · S${season} E${episode}` : ""}</h2>
      </div>
      <button type="button" onClick={onClose} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/65 hover:border-white/30">Close player</button>
    </div>

    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black shadow-2xl">
      <iframe
        key={activeProvider + urls[activeProvider]}
        ref={iframeRef}
        src={urls[activeProvider]}
        title={`${title} ${type === "tv" ? `Season ${season} Episode ${episode}` : "Movie"} player`}
        onLoad={handleFrameLoad}
        className="absolute inset-0 h-full w-full border-0"
        allow="autoplay; fullscreen"
        allowFullScreen
        loading="lazy"
      />
    </div>

    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" aria-label="Player providers">
        <button type="button" aria-pressed={activeProvider === "cinemaos"} onClick={() => selectProvider("cinemaos")} className={`rounded-lg border px-4 py-2 text-xs font-semibold transition ${activeProvider === "cinemaos" ? "border-[#D0A839] bg-[#D0A839]/15 text-[#FFE0C2]" : "border-white/15 text-white/60 hover:border-white/30"}`}>CinemaOS</button>
        <button type="button" aria-pressed={activeProvider === "vidrift"} onClick={() => selectProvider("vidrift")} className={`rounded-lg border px-4 py-2 text-xs font-semibold transition ${activeProvider === "vidrift" ? "border-[#D0A839] bg-[#D0A839]/15 text-[#FFE0C2]" : "border-white/15 text-white/60 hover:border-white/30"}`}>VidRift</button>
      </div>
      <span role="status" aria-live="polite" className="text-xs text-white/50">{status}</span>
    </div>
    <div className="mt-3 flex justify-end">
      <button type="button" onClick={onOpenFullPlayer} className="rounded-lg border border-[#D0A839]/45 px-4 py-2 text-xs font-semibold text-[#FFE0C2] hover:bg-[#D0A839]/10">Open full player &amp; all existing servers</button>
    </div>
  </>;
}
