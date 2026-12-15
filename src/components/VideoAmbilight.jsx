import { useCallback, useEffect, useRef, useState } from "react";

const SAMPLE_WIDTH = 64;
const SAMPLE_HEIGHT = 36;
const SAMPLE_INTERVAL_MS = 75;
const SMOOTHING = 0.34;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function averageRegion(pixels, width, height, region) {
  let red = 0;
  let green = 0;
  let blue = 0;
  let weightTotal = 0;

  for (let y = region.y0; y < region.y1; y += 1) {
    for (let x = region.x0; x < region.x1; x += 1) {
      const index = (y * width + x) * 4;
      const alpha = pixels[index + 3] / 255;
      const r = pixels[index];
      const g = pixels[index + 1];
      const b = pixels[index + 2];
      const brightness = (r + g + b) / 3;
      if (alpha < 0.35 || brightness < 7) continue;

      // Slightly favour visible mid/highlight colours over near-black letterboxing.
      const weight = alpha * (0.35 + Math.min(1, brightness / 150) * 0.65);
      red += r * weight;
      green += g * weight;
      blue += b * weight;
      weightTotal += weight;
    }
  }

  if (!weightTotal) return null;
  return [
    Math.round(red / weightTotal),
    Math.round(green / weightTotal),
    Math.round(blue / weightTotal),
  ];
}

function blend(previous, next) {
  if (!previous) return next;
  return next.map((value, index) => Math.round(previous[index] + (value - previous[index]) * SMOOTHING));
}

function rgba(rgb, alpha) {
  if (!rgb) return `rgba(208,168,57,${alpha})`;
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

export default function VideoAmbilight({ targetRef, shellRef }) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const [quality, setQuality] = useState("waiting");
  const [intensity, setIntensity] = useState(72);
  const intensityRef = useRef(72);
  const streamRef = useRef(null);
  const videoRef = useRef(null);
  const frameRef = useRef(0);
  const lastSampleRef = useRef(0);
  const qualityRef = useRef(false);
  const coloursRef = useRef({ top: null, right: null, bottom: null, left: null });

  const clearGlow = useCallback(() => {
    const shell = shellRef.current;
    if (!shell) return;
    shell.style.removeProperty("filter");
    shell.style.removeProperty("box-shadow");
    shell.removeAttribute("data-pri-ambilight");
  }, [shellRef]);

  const stopCapture = useCallback((updateUi = true) => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    videoRef.current = null;
    coloursRef.current = { top: null, right: null, bottom: null, left: null };
    clearGlow();
    if (updateUi) {
      setActive(false);
      qualityRef.current = false;
      setQuality("waiting");
    }
  }, [clearGlow]);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "hidden" && streamRef.current) stopCapture();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [stopCapture]);

  useEffect(() => () => stopCapture(false), [stopCapture]);

  const startCapture = async () => {
    setError("");
    qualityRef.current = false;
    setQuality("waiting");
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("Live Ambilight needs a browser with tab-capture support. Try an updated Chrome or Edge.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 20 } },
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      const displaySurface = track?.getSettings?.().displaySurface;
      if (displaySurface && displaySurface !== "browser") {
        stream.getTracks().forEach((item) => item.stop());
        setError("Choose the PRI-ANI browser tab in the share picker. Window or full-screen capture is not used.");
        return;
      }

      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();

      const canvas = document.createElement("canvas");
      canvas.width = SAMPLE_WIDTH;
      canvas.height = SAMPLE_HEIGHT;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("The browser could not initialise the colour sampler.");

      streamRef.current = stream;
      videoRef.current = video;
      track.addEventListener("ended", () => stopCapture(), { once: true });
      lastSampleRef.current = 0;
      setActive(true);

      const regions = {
        top: { x0: 5, x1: 59, y0: 0, y1: 5 },
        right: { x0: 54, x1: 64, y0: 4, y1: 32 },
        bottom: { x0: 5, x1: 59, y0: 31, y1: 36 },
        left: { x0: 0, x1: 10, y0: 4, y1: 32 },
      };

      const sample = (timestamp) => {
        frameRef.current = requestAnimationFrame(sample);
        if (timestamp - lastSampleRef.current < SAMPLE_INTERVAL_MS) return;
        const target = targetRef.current;
        const shell = shellRef.current;
        if (!target || !shell || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

        const rect = target.getBoundingClientRect();
        const left = clamp(rect.left, 0, window.innerWidth);
        const top = clamp(rect.top, 0, window.innerHeight);
        const right = clamp(rect.right, 0, window.innerWidth);
        const bottom = clamp(rect.bottom, 0, window.innerHeight);
        const width = right - left;
        const height = bottom - top;
        if (width < 2 || height < 2) return;

        const scaleX = video.videoWidth / window.innerWidth;
        const scaleY = video.videoHeight / window.innerHeight;

        try {
          context.drawImage(
            video,
            left * scaleX,
            top * scaleY,
            width * scaleX,
            height * scaleY,
            0,
            0,
            SAMPLE_WIDTH,
            SAMPLE_HEIGHT,
          );
          const pixels = context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data;
          const next = {};
          for (const [side, region] of Object.entries(regions)) {
            const measured = averageRegion(pixels, SAMPLE_WIDTH, SAMPLE_HEIGHT, region);
            if (measured) next[side] = blend(coloursRef.current[side], measured);
          }

          if (!Object.keys(next).length) return;
          coloursRef.current = { ...coloursRef.current, ...next };
          const c = coloursRef.current;
          const glow = clamp(intensityRef.current / 72, 0.2, 1.5);
          const blur = (value) => Math.round(value * (0.9 + glow * 0.52));
          shell.style.setProperty(
            "box-shadow",
            `0 -${blur(24)}px ${blur(112)}px -${blur(24)}px ${rgba(c.top, 0.96 * glow)}, ${blur(24)}px 0 ${blur(124)}px -${blur(26)}px ${rgba(c.right, 0.94 * glow)}, 0 ${blur(24)}px ${blur(124)}px -${blur(26)}px ${rgba(c.bottom, 0.96 * glow)}, -${blur(24)}px 0 ${blur(124)}px -${blur(26)}px ${rgba(c.left, 0.94 * glow)}, 0 0 ${blur(164)}px -${blur(34)}px ${rgba(c.top, 0.48 * glow)}, 0 0 ${blur(220)}px -${blur(60)}px ${rgba(c.bottom, 0.22 * glow)}`,
          );
          shell.style.setProperty(
            "filter",
            `drop-shadow(0 0 ${blur(34)}px ${rgba(c.top, 0.34 * glow)}) drop-shadow(0 0 ${blur(72)}px ${rgba(c.bottom, 0.28 * glow)})`,
          );
          shell.dataset.priAmbilight = "live";
          if (!qualityRef.current) {
            qualityRef.current = true;
            setQuality("live");
          }
          lastSampleRef.current = timestamp;
        } catch {
          setError("This browser or playback source is blocking frame sampling. Live Ambilight cannot read this source.");
          stopCapture();
        }
      };

      frameRef.current = requestAnimationFrame(sample);
    } catch (captureError) {
      if (captureError?.name === "NotAllowedError") {
        setError("Tab sharing was cancelled. Allow sharing and select the PRI-ANI tab to start Ambilight.");
      } else {
        setError(captureError?.message || "Could not start Live Ambilight in this browser.");
      }
      stopCapture();
    }
  };

  return (
    <section className="mb-3 border-b border-white/10 pb-3" aria-label="Live video ambience">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse bg-emerald-400" : "bg-amber-400/70"}`} />
            <p className="text-[9px] font-bold uppercase tracking-[.2em] text-white/55">PRI Ambient Light</p>
            {active && <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-emerald-300">Live</span>}
          </div>
          <p className="mt-1 text-xs text-white/70">Live video-colour matching · wide four-sided cinematic bloom</p>
          <p className="mt-1 text-[10px] leading-4 text-white/40">Enable tab sharing and choose this PRI-ANI tab. Colour sampling stays on your device.</p>
          <label className="mt-3 flex max-w-sm items-center gap-3 text-[10px] text-white/55">
            <span className="shrink-0 uppercase tracking-wider">Glow intensity</span>
            <input
              aria-label="Glow intensity"
              type="range"
              min="20"
              max="100"
              step="5"
              value={intensity}
              onChange={(event) => setIntensity(Number(event.target.value))}
              className="h-1 min-w-24 flex-1 cursor-pointer accent-amber-400"
            />
            <span className="w-8 text-right font-mono text-amber-200/80">{intensity}%</span>
          </label>
        </div>
        {active ? (
          <button type="button" onClick={() => stopCapture()} className="rounded-full border border-red-400/40 px-3 py-2 text-[10px] font-semibold text-red-200 transition hover:bg-red-400/10">Turn off</button>
        ) : (
          <button type="button" onClick={startCapture} className="rounded-full border border-amber-400/45 bg-amber-400/10 px-3 py-2 text-[10px] font-semibold text-amber-100 transition hover:bg-amber-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300">Enable Ambilight</button>
        )}
      </div>
      {active && <p role="status" className="mt-2 text-[10px] text-emerald-300/80">{quality === "live" ? "Live colour is driving the wide glow around all four sides of the player." : "Capture connected · waiting for the first video frame."}</p>}
      {error && <p role="status" className="mt-2 text-[10px] leading-4 text-amber-200/85">{error}</p>}
    </section>
  );
}
