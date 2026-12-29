"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

const KEY_ON = "z-anime-ambient-enabled";
const KEY_COVERAGE = "z-anime-ambient-coverage";
const EVENT = "z-anime-ambient-change";
const DEFAULTS = { enabled: true, coverage: 50 };

export interface AmbientPrefs {
  enabled: boolean;
  coverage: number;
}

export interface AmbientContextValue extends AmbientPrefs {
  hydrated: boolean;
  setEnabled: (enabled: boolean) => void;
  setCoverage: (coverage: number) => void;
}

export const clampCoverage = (n: number): number =>
  Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : DEFAULTS.coverage)));
export const ambientSpread = (c: number): number => 5 + clampCoverage(c) * 0.35;
export const ambientBlur = (c: number): number => 24 + clampCoverage(c) * 0.76;

const AmbientContext = createContext<AmbientContextValue | null>(null);

function readPrefs(): AmbientPrefs {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const e = window.localStorage.getItem(KEY_ON);
    const c = window.localStorage.getItem(KEY_COVERAGE);
    return {
      enabled: e === null ? DEFAULTS.enabled : e === "true",
      coverage: c === null ? DEFAULTS.coverage : clampCoverage(Number(c)),
    };
  } catch {
    return DEFAULTS;
  }
}

export function AmbientPrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<AmbientPrefs>(DEFAULTS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const sync = () => {
      setPrefs(readPrefs());
      setHydrated(true);
    };
    sync();

    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY_ON || e.key === KEY_COVERAGE) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(EVENT, sync);
    };
  }, []);

  const commit = useCallback((next: { enabled: boolean; coverage: number }) => {
    const clean = { enabled: !!next.enabled, coverage: clampCoverage(next.coverage) };
    setPrefs(clean);
    setHydrated(true);
    try {
      window.localStorage.setItem(KEY_ON, String(clean.enabled));
      window.localStorage.setItem(KEY_COVERAGE, String(clean.coverage));
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const value = useMemo<AmbientContextValue>(
    () => ({
      ...prefs,
      hydrated,
      setEnabled: (enabled) => commit({ ...prefs, enabled }),
      setCoverage: (coverage) => commit({ ...prefs, coverage }),
    }),
    [prefs, hydrated, commit],
  );

  return <AmbientContext.Provider value={value}>{children}</AmbientContext.Provider>;
}

export function useAmbientPrefs(): AmbientContextValue {
  const ctx = useContext(AmbientContext);
  if (!ctx) throw new Error("useAmbientPrefs must be used inside <AmbientPrefsProvider>");
  return ctx;
}

const SAMPLE_W = 96;
const SAMPLE_H = 54;
const INTERVAL_MS = 100;

type Rgb = [number, number, number];

const clamp255 = (v: number): number => Math.max(0, Math.min(255, v));
const rgbToCss = ([r, g, b]: Rgb): string =>
  `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;

const reducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Average colour of a poster / episode still. Resolves null on CORS or load failure. */
function samplePosterColor(url: string, isCancelled: () => boolean): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      if (isCancelled()) {
        resolve(null);
        return;
      }
      try {
        const c = document.createElement("canvas");
        c.width = 32;
        c.height = 32;
        const x = c.getContext("2d", { willReadFrequently: true });
        if (!x) {
          resolve(null);
          return;
        }
        x.drawImage(img, 0, 0, 32, 32);
        const { data } = x.getImageData(0, 0, 32, 32);
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 16) continue;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          n += 1;
        }
        resolve(n ? rgbToCss([r / n, g / n, b / n]) : null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export interface AmbientGlowProps {
  children?: ReactNode;
  videoRef?: RefObject<HTMLVideoElement | null>;
  posterUrl?: string;
  fallbackColor?: string;
  allowedMessageOrigins?: string[];
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
}

export function AmbientGlow({
  children,
  videoRef,
  posterUrl,
  fallbackColor,
  allowedMessageOrigins,
  className = "",
  style,
  disabled = false,
}: AmbientGlowProps) {
  const { enabled, coverage, hydrated } = useAmbientPrefs();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const active = hydrated && enabled && !disabled;

  const [posterColor, setPosterColor] = useState<string | null>(fallbackColor ?? null);
  const posterColorRef = useRef<string | null>(fallbackColor ?? null);
  const remoteColorRef = useRef<{ color: string; at: number } | null>(null);

  useEffect(() => {
    posterColorRef.current = posterColor;
  }, [posterColor]);

  // spread + blur from coverage
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    wrap.style.setProperty("--ambient-spread", `${ambientSpread(coverage).toFixed(2)}%`);
    wrap.style.setProperty("--ambient-blur", `${ambientBlur(coverage).toFixed(2)}px`);
  }, [coverage]);

  // Title / episode-based fallback colour
  useEffect(() => {
    let cancelled = false;
    setPosterColor(fallbackColor ?? null);
    posterColorRef.current = fallbackColor ?? null;
    if (posterUrl) {
      samplePosterColor(posterUrl, () => cancelled).then((c) => {
        if (cancelled || !c) return;
        setPosterColor(c);
        posterColorRef.current = c;
      });
    }
    return () => {
      cancelled = true;
    };
  }, [posterUrl, fallbackColor]);

  // Real-time colour from an iframe we control (postMessage bridge)
  const originsKey = (allowedMessageOrigins ?? []).join("|");
  useEffect(() => {
    const allowed = originsKey ? originsKey.split("|") : [];
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin && !allowed.includes(e.origin)) return;
      const d = e.data as { type?: unknown; r?: unknown; g?: unknown; b?: unknown } | null;
      if (!d || typeof d !== "object" || d.type !== "z-ambient-color") return;
      const { r, g, b } = d;
      if (typeof r !== "number" || typeof g !== "number" || typeof b !== "number") return;
      if (![r, g, b].every((v) => Number.isFinite(v))) return;
      remoteColorRef.current = {
        color: rgbToCss([clamp255(r), clamp255(g), clamp255(b)]),
        at: Date.now(),
      };
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [originsKey]);

  // Sampling loop
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const hide = () => {
      wrap.dataset.ambientActive = "false";
    };
    if (!active) {
      hide();
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      hide();
      return;
    }

    let cancelled = false;
    let lastVideo: HTMLVideoElement | null = null;
    let lastSrc = "";
    let prev: Rgb | null = null;
    let lastApplied = "";

    const apply = (color: string, mode: "video" | "poster") => {
      const key = `${mode}|${color}`;
      if (key === lastApplied && wrap.dataset.ambientActive === "true") return;
      lastApplied = key;
      wrap.style.setProperty("--ambient-color", color);
      wrap.dataset.ambientMode = mode;
      wrap.dataset.ambientActive = "true";
    };

    const applyFallback = (): boolean => {
      const pc = posterColorRef.current;
      if (!pc) return false;
      apply(pc, "poster");
      return true;
    };

    const tick = () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible" || reducedMotion()) {
        hide();
        return;
      }

      // 1) real-time colour sent by an iframe we control
      const remote = remoteColorRef.current;
      if (remote && Date.now() - remote.at < 2000) {
        apply(remote.color, "video");
        return;
      }

      // 2) no native <video> inside = iframe player -> title-based glow
      const video: HTMLVideoElement | null =
        videoRef?.current ?? wrap.querySelector<HTMLVideoElement>("video");
      if (!video) {
        if (!applyFallback()) hide();
        return;
      }

      if (video !== lastVideo) {
        lastVideo = video;
        lastSrc = "";
        prev = null;
      }
      const src = video.currentSrc || video.src || "";
      if (src !== lastSrc) {
        lastSrc = src;
        prev = null;
      }

      if (video.paused || video.ended || video.readyState < 2 || video.videoWidth === 0) {
        hide();
        return;
      }

      try {
        ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
        const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        const count = data.length / 4;
        const target: Rgb = [r / count, g / count, b / count];
        const mixed: Rgb = prev
          ? [
              prev[0] + (target[0] - prev[0]) * 0.4,
              prev[1] + (target[1] - prev[1]) * 0.4,
              prev[2] + (target[2] - prev[2]) * 0.4,
            ]
          : target;
        prev = mixed;
        apply(rgbToCss(mixed), "video");
      } catch {
        // 3) native video exists but is CORS-tainted -> poster colour while playing
        if (!applyFallback()) hide();
      }
    };

    tick();
    const id = window.setInterval(tick, INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      hide();
    };
  }, [active, videoRef]);

  return (
    <div ref={wrapRef} className={`watch-ambient-light ${className}`} style={style}>
      <div className="watch-ambient-glow" aria-hidden="true" />
      <div className="watch-ambient-content">{children}</div>
    </div>
  );
}