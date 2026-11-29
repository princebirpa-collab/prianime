import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, Volume2, VolumeX, Maximize, Gauge, Captions, RotateCcw, AlertTriangle, ExternalLink } from "lucide-react";
import { formatClock } from "@/lib/format";
import ServerVideoPlayer from "@/components/video/ServerVideoPlayer";
import { parseVidstuckUrl } from "@/components/video/vidstuckUrls";

const RATES = [0.75, 1, 1.25, 1.5, 2];

export default function VideoPlayer({ src, poster, subtitles, title, startAt = 0, onProgress, onEnded }) {
  const videoRef = useRef(null);
  const shellRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const subtitleTracks = useMemo(() => Array.isArray(subtitles) ? subtitles.filter((track) => track?.src) : subtitles ? [{ src: subtitles, lang: "en", label: "English" }] : [], [subtitles]);
  const [selectedSubtitle, setSelectedSubtitle] = useState(subtitleTracks.length ? "0" : "-1");

  const [failed, setFailed] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [ambient, setAmbient] = useState(true);
  const [ambientIntensity, setAmbientIntensity] = useState(55);

  useEffect(() => {
    setFailed(false);
    setTime(startAt);
    setPlaying(false);
  }, [src, startAt]);

  const toggle = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      try {
        await video.play();
      } catch (playError) {
        // A blocked autoplay is not a broken source â€” leave the play button up.
        if (playError?.name !== "NotAllowedError") setFailed(true);
      }
    } else {
      video.pause();
    }
  };

  const seek = (event) => {
    const video = videoRef.current;
    if (!video) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    video.currentTime = ratio * (video.duration || 0);
  };

  const changeRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleVolume = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = video.muted || video.volume === 0 ? 1 : 0;
    video.muted = next === 0;
    video.volume = next;
    setVolume(next);
  };

  const fullscreen = () => {
    const shell = shellRef.current;
    if (!shell) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else shell.requestFullscreen?.();
  };

  const vidstuck = parseVidstuckUrl(src);
  if (vidstuck) {
    const halo = ambient ? `0 0 ${ambientIntensity}px rgba(48,160,150,${ambientIntensity/250}), 0 0 ${ambientIntensity*1.7}px rgba(24,105,120,${ambientIntensity/450})` : "none";
    return (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border border-border/70 bg-card/50 p-3">
          <div className="flex items-center gap-2"><span className="text-xs font-semibold tracking-wide">AMBIENT LIGHTING</span><span className="text-[10px] text-muted-foreground">PLAYER GLOW</span></div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" aria-pressed={ambient} onClick={() => setAmbient(v => !v)} className="border border-border px-3 py-2 text-xs font-semibold hover:border-primary/60">{ambient ? "LIGHT ON" : "LIGHT OFF"}</button>
            {ambient && <label className="flex items-center gap-2 text-xs text-muted-foreground">Intensity <input aria-label="Ambient lighting intensity" type="range" min="15" max="90" step="5" value={ambientIntensity} onChange={e => setAmbientIntensity(Number(e.target.value))} className="w-28 accent-teal-400" /><span className="w-8 tabular-nums">{ambientIntensity}%</span></label>}
          </div>
        </div>
        <div className="rounded-xl bg-black transition-shadow duration-300" style={{boxShadow:halo}}>
          <ServerVideoPlayer key={`${vidstuck.mediaType}:${vidstuck.tmdbId}`} src={src} title={title} startAt={startAt} onProgress={onProgress} />
        </div>
      </section>
    );
  }

  // An ordinary webpage URL (HTML, not a media file) can never play in a <video>
  // element or a generic iframe â€” say so instead of failing at playback time.
  if (/^https?:\/\//i.test(src || "") && !/\.(mp4|webm|ogg|ogv|m4v|mov|m3u8|mpd)([?#]|$)/i.test(src)) {
    return (
      <div className="grid aspect-video w-full place-items-center rounded-2xl bg-black px-6 text-center">
        <div>
          <AlertTriangle className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
          <p className="mt-3 font-display text-lg text-white">This source cannot be embedded</p>
          <p className="mt-1 max-w-md text-sm text-white/60">
            It is a webpage link, not a supported video file or official player embed. Add a direct MP4/WebM file or a provider embed URL instead.
          </p>
          <a
            href={src}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm text-white transition hover:border-primary hover:text-primary"
          >
            Open original page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div ref={shellRef} className="group relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-[0_18px_60px_rgba(0,0,0,.45)]" style={{ boxShadow: ambient ? `0 0 ${ambientIntensity}px rgba(48,160,150,${ambientIntensity/250}), 0 0 ${ambientIntensity*1.7}px rgba(24,105,120,${ambientIntensity/450})` : undefined }}>
      {ambient && <div aria-hidden="true" className="pointer-events-none absolute -inset-[15%] z-0 blur-3xl" style={{ background: `radial-gradient(ellipse at center, rgba(32,125,130,${ambientIntensity/220}) 0%, rgba(20,70,90,${ambientIntensity/330}) 45%, transparent 75%)` }} />}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-2 border border-white/15 bg-black/55 px-2 py-1.5 backdrop-blur-sm">
        <span className="text-[9px] uppercase tracking-[.16em] text-white/60">Ambient</span><button type="button" onClick={() => setAmbient(v => !v)} aria-pressed={ambient} className="text-[10px] text-white/80">{ambient ? "ON" : "OFF"}</button>{ambient && <input aria-label="Ambient intensity" type="range" min="15" max="90" value={ambientIntensity} onChange={e => setAmbientIntensity(Number(e.target.value))} className="w-16 accent-teal-400" />}
      </div>
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        className="h-full w-full object-contain"
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
          if (startAt > 0 && startAt < event.currentTarget.duration - 5) {
            event.currentTarget.currentTime = startAt;
          }
        }}
        onTimeUpdate={(event) => {
          const current = event.currentTarget.currentTime;
          setTime(current);
          onProgress?.(current, event.currentTarget.duration || 0);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onEnded={() => {
          setPlaying(false);
          onEnded?.();
        }}
        onError={() => setFailed(true)}
      >
        {subtitleTracks.map((track, index) => (
          <track
            key={track.src + index}
            kind="subtitles"
            src={track.src}
            srcLang={track.lang || "en"}
            label={track.label || track.lang || `Subtitle ${index + 1}`}
            default={String(index) === selectedSubtitle}
          />
        ))}
      </video>

      {!playing && !failed && (
        <button
          type="button"
          onClick={toggle}
          aria-label="Play video"
          className="absolute inset-0 grid place-items-center bg-black/25 transition hover:bg-black/15"
        >
          <span className="grid h-16 w-16 place-items-center rounded-full border border-primary/70 bg-black/50 backdrop-blur transition group-hover:scale-105">
            <Play className="ml-1 h-6 w-6 fill-primary text-primary" aria-hidden="true" />
          </span>
        </button>
      )}

      {buffering && !failed && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-black/85 px-6 text-center">
          <div>
            <AlertTriangle className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
            <p className="mt-3 font-display text-lg text-white">This video could not be played.</p>
            <p className="mt-1 text-sm text-white/60">
              The source may be offline or the provider link expired. Try another title from the theatre.
            </p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                videoRef.current?.load();
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm text-white transition hover:border-primary hover:text-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
            </button>
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pb-3 pt-10 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <button
          type="button"
          onClick={seek}
          aria-label="Seek"
          className="group/seek relative block h-4 w-full"
        >
          <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25 transition group-hover/seek:h-1.5" />
          <span
            className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary transition group-hover/seek:h-1.5"
            style={{ width: `${duration ? (time / duration) * 100 : 0}%` }}
          />
        </button>

        <div className="mt-1 flex items-center gap-1.5 text-white">
          <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="p-2">
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button type="button" onClick={toggleVolume} aria-label={volume ? "Mute" : "Unmute"} className="p-2">
            {volume ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <span className="font-mono text-[11px] tabular-nums text-white/80">
            {formatClock(time)} / {formatClock(duration)}
          </span>

          <div className="ml-auto flex items-center gap-1">
            {subtitleTracks.length > 0 && (
              <label className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[10px] text-white/80" aria-label="Subtitle language">
                <Captions className="h-4 w-4 text-primary" />
                <select
                  value={selectedSubtitle}
                  onChange={(event) => {
                    const value = event.target.value;
                    setSelectedSubtitle(value);
                    const tracks = videoRef.current?.textTracks;
                    if (tracks) Array.from(tracks).forEach((track, index) => {
                      track.mode = value === String(index) ? "showing" : "disabled";
                    });
                  }}
                  className="max-w-[110px] bg-transparent text-[10px] text-white outline-none"
                >
                  <option value="-1" className="bg-[#111]">Off</option>
                  {subtitleTracks.map((track, index) => (
                    <option key={track.src + index} value={String(index)} className="bg-[#111]">
                      {track.label || track.lang || `Track ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" onClick={changeRate} aria-label="Playback speed" className="flex items-center gap-1 px-2 py-2 text-[11px]">
              <Gauge className="h-4 w-4" />
              {rate}Ã—
            </button>
            <button type="button" onClick={fullscreen} aria-label="Fullscreen" className="p-2">
              <Maximize className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
