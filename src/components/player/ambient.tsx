"use client";

import {
  createContext,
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
const DEFAULT_FALLBACK = "#7c3aed";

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

function savePrefs(next: AmbientPrefs): AmbientPrefs {
  const clean = { enabled: !!next.enabled, coverage: clampCoverage(next.coverage) };
  try {
    window.localStorage.setItem(KEY_ON, String(clean.enabled));
    window.localStorage.setItem(KEY_COVERAGE, String(clean.coverage));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(EVENT));
  return clean;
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
      if (e.key === null || e.key === KEY_ON || e.key === KEY_COVERAGE) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(EVENT, sync);
    };
  }, []);

  const value = useMemo<AmbientContextValue>(
    () => ({
      ...prefs,
      hydrated,
      setEnabled: (enabled) => setPrefs((p) => savePrefs({ ...p, enabled })),
      setCoverage: (coverage) => setPrefs((p) => savePrefs({ ...p, coverage })),
    }),
    [prefs, hydrated],
  );

  return <AmbientContext.Provider value={value}>{children}</AmbientContext.Provider>;
}

export function useAmbientPrefs(): AmbientContextValue {
  const ctx = useContext(AmbientContext);
  const [prefs, setPrefs] = useState<AmbientPrefs>(DEFAULTS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (ctx) return undefined;
    const sync = () => {
      setPrefs(readPrefs());
      setHydrated(true);
    };
    sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === KEY_ON || e.key === KEY_COVERAGE) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(EVENT, sync);
    };
  }, [ctx]);

  return useMemo<AmbientContextValue>(() => {
    if (ctx) return ctx;
    return {
      ...prefs,
      hydrated,
      setEnabled: (enabled) => setPrefs((p) => savePrefs({ ...p, enabled })),
      setCoverage: (coverage) => setPrefs((p) => savePrefs({ ...p, coverage })),
    };
  }, [ctx, prefs, hydrated]);
}

const SAMPLE_W = 64;
const SAMPLE_H = 36;
const INTERVAL_MS = 80;
const REMOTE_TTL_MS = 2500;

type Rgb = [number, number, number];

const clamp255 = (v: number): number => Math.max(0, Math.min(255, v));
const rgbToCss = ([r, g, b]: Rgb): string =>
  `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;

function cssColor(input: string | undefined): string {
  return input && input.trim() ? input.trim() : DEFAULT_FALLBACK;
}

/** Brightness floor + saturation boost so the halo always looks vivid. */
function glowify([r, g, b]: Rgb): Rgb {
  const max = Math.max(r, g, b);
  if (max < 104) {
    const k = 104 / Math.max(1, max);
    r *= k;
    g *= k;
    b *= k;
  }
  const mean = (r + g + b) / 3;
  const sat = 1.28;
  r = mean + (r - mean) * sat;
  g = mean + (g - mean) * sat;
  b = mean + (b - mean) * sat;
  const gain = 1.1;
  return [clamp255(r * gain), clamp255(g * gain), clamp255(b * gain)];
}

const posterCache = new Map<string, string>();

/** Average colour of a poster/still. Resolves null on CORS or load failure. */
function samplePosterGlow(url: string, isCancelled: () => boolean): Promise<string | null> {
  const cached = posterCache.get(url);
  if (cached) return Promise.resolve(cached);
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
        if (!n) {
          resolve(null);
          return;
        }
        const color = rgbToCss(glowify([r / n, g / n, b / n]));
        posterCache.set(url, color);
        resolve(color);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

const CSS = `
.zamb{position:relative;isolation:isolate;z-index:0;--zamb-color:${DEFAULT_FALLBACK};--zamb-spread:22.5%;--zamb-blur:62px;--zamb-opacity:0.62}
.zamb-halo{position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:0;transition:opacity 600ms ease;transform:translateZ(0);will-change:opacity,transform}
.zamb[data-zamb-ready="true"] .zamb-halo{opacity:1}
.zamb[data-zamb-mode="fallback"][data-zamb-ready="true"] .zamb-halo{animation:zamb-breathe 6s ease-in-out infinite}
.zamb-glow{position:absolute;background:var(--zamb-color);pointer-events:none;transition:background-color 450ms linear;transform:translateZ(0)}
.zamb-glow--outer{inset:calc(-1 * var(--zamb-spread));border-radius:2.75rem;filter:blur(var(--zamb-blur)) saturate(1.35);opacity:var(--zamb-opacity)}
.zamb-glow--inner{inset:calc(-0.28 * var(--zamb-spread));border-radius:1.75rem;filter:blur(calc(var(--zamb-blur) * 0.34)) saturate(1.55);opacity:calc(var(--zamb-opacity) * 0.6)}
.zamb[data-zamb-mode="video"] .zamb-glow--inner{opacity:calc(var(--zamb-opacity) * 0.8)}
.zamb-content{position:relative;z-index:1;height:100%}
@keyframes zamb-breathe{0%,100%{opacity:1;transform:translateZ(0) scale(0.985)}50%{opacity:0.84;transform:translateZ(0) scale(1.02)}}
@media (max-width:640px){.zamb{--zamb-opacity:0.42}}
@media (prefers-reduced-motion:reduce){.zamb-halo,.zamb-glow{animation:none !important;transition:none !important}.zamb[data-zamb-mode="fallback"] .zamb-halo{opacity:1;transform:none}}
`;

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
  fallbackColor = DEFAULT_FALLBACK,
  allowedMessageOrigins,
  className = "",
  style,
  disabled = false,
}: AmbientGlowProps) {
  const { enabled, coverage, hydrated } = useAmbientPrefs();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const active = hydrated && enabled && !disabled;

  const fallbackCss = useMemo(() => cssColor(fallbackColor), [fallbackColor]);
  const [posterColor, setPosterColor] = useState<string | null>(fallbackCss);
  const posterColorRef = useRef<string | null>(fallbackCss);
  const remoteColorRef = useRef<{ color: string; at: number } | null>(null);

  useEffect(() => {
    posterColorRef.current = posterColor;
  }, [posterColor]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    wrap.style.setProperty("--zamb-spread", `${ambientSpread(coverage).toFixed(2)}%`);
    wrap.style.setProperty("--zamb-blur", `${ambientBlur(coverage).toFixed(2)}px`);
  }, [coverage]);

  useEffect(() => {
    let cancelled = false;
    setPosterColor(fallbackCss);
    posterColorRef.current = fallbackCss;
    if (posterUrl) {
      samplePosterGlow(posterUrl, () => cancelled).then((c) => {
        if (cancelled || !c) return;
        setPosterColor(c);
        posterColorRef.current = c;
      });
    }
    return () => {
      cancelled = true;
    };
  }, [posterUrl, fallbackCss]);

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

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (!active) {
      wrap.dataset.zambReady = "false";
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      wrap.dataset.zambReady = "false";
      return;
    }

    let cancelled = false;
    let lastVideo: HTMLVideoElement | null = null;
    let lastSrc = "";
    let prev: Rgb | null = null;
    let lastApplied = "";

    const apply = (color: string, mode: "video" | "fallback") => {
      const key = `${mode}|${color}`;
      if (key !== lastApplied) {
        lastApplied = key;
        wrap.style.setProperty("--zamb-color", color);
        wrap.dataset.zambMode = mode;
      }
      if (wrap.dataset.zambReady !== "true") wrap.dataset.zambReady = "true";
    };

    const applyFallback = () => {
      apply(posterColorRef.current || fallbackCss, "fallback");
    };

    const tick = () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;

      const remote = remoteColorRef.current;
      if (remote && Date.now() - remote.at < REMOTE_TTL_MS) {
        apply(remote.color, "video");
        return;
      }

      const video: HTMLVideoElement | null =
        videoRef?.current ?? wrap.querySelector<HTMLVideoElement>("video");
      if (!video) {
        applyFallback();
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
        prev = null;
        applyFallback();
        return;
      }

      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        ctx.drawImage(video, vw * 0.04, vh * 0.04, vw * 0.92, vh * 0.92, 0, 0, SAMPLE_W, SAMPLE_H);
        const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        let dr = 0;
        let dg = 0;
        let db = 0;
        let dn = 0;
        for (let i = 0; i < data.length; i += 4) {
          const pr = data[i];
          const pg = data[i + 1];
          const pb = data[i + 2];
          dr += pr;
          dg += pg;
          db += pb;
          dn += 1;
          if (pr + pg + pb < 54) continue;
          r += pr;
          g += pg;
          b += pb;
          n += 1;
        }
        const useBright = n >= dn * 0.25;
        const raw: Rgb = useBright
          ? [r / n, g / n, b / n]
          : [dr / Math.max(1, dn), dg / Math.max(1, dn), db / Math.max(1, dn)];
        const target = glowify(raw);
        const mixed: Rgb = prev
          ? [
              prev[0] + (target[0] - prev[0]) * 0.35,
              prev[1] + (target[1] - prev[1]) * 0.35,
              prev[2] + (target[2] - prev[2]) * 0.35,
            ]
          : target;
        prev = mixed;
        apply(rgbToCss(mixed), "video");
      } catch {
        applyFallback();
      }
    };

    tick();
    const id = window.setInterval(tick, INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [active, videoRef, fallbackCss]);

  return (
    <>
      <style>{CSS}</style>
      <div ref={wrapRef} className={`zamb ${className}`.trim()} style={style}>
        <div className="zamb-halo" aria-hidden="true">
          <div className="zamb-glow zamb-glow--outer" />
          <div className="zamb-glow zamb-glow--inner" />
        </div>
        <div className="zamb-content">{children}</div>
      </div>
    </>
  );
}