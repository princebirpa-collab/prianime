import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type CSSProperties, type ReactNode, type RefObject,
} from "react";

const KEY_ON = "z-anime-ambient-enabled";
const KEY_COVERAGE = "z-anime-ambient-coverage";
const EVENT = "z-anime-ambient-change";
const DEFAULTS = { enabled: true, coverage: 50 };

export const clampCoverage = (n: number) =>
  Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : DEFAULTS.coverage)));
export const ambientSpread = (c: number) => 5 + clampCoverage(c) * 0.35;
export const ambientBlur = (c: number) => 24 + clampCoverage(c) * 0.76;

type AmbientCtx = {
  enabled: boolean;
  coverage: number;
  hydrated: boolean;
  setEnabled: (enabled: boolean) => void;
  setCoverage: (coverage: number) => void;
};

const AmbientContext = createContext<AmbientCtx | null>(null);

function readPrefs() {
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
  const [prefs, setPrefs] = useState(DEFAULTS);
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
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const value = useMemo<AmbientCtx>(() => ({
    ...prefs, hydrated,
    setEnabled: (enabled) => commit({ ...prefs, enabled }),
    setCoverage: (coverage) => commit({ ...prefs, coverage }),
  }), [prefs, hydrated, commit]);

  return <AmbientContext.Provider value={value}>{children}</AmbientContext.Provider>;
}

export function useAmbientPrefs() {
  const ctx = useContext(AmbientContext);
  if (!ctx) throw new Error("useAmbientPrefs must be used inside <AmbientPrefsProvider>");
  return ctx;
}

const SAMPLE_W = 96;
const SAMPLE_H = 54;
const INTERVAL_MS = 100;
const reducedMotion = () => typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function AmbientGlow({
  children, videoRef, posterUrl, fallbackColor, allowedMessageOrigins, className = "", style, disabled = false,
}: {
  children: ReactNode;
  videoRef?: RefObject<HTMLVideoElement | null>;\n  posterUrl?: string;\n  fallbackColor?: string;\n  allowedMessageOrigins?: string[];
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
}) {
  const { enabled, coverage, hydrated } = useAmbientPrefs();
  const wrapRef = useRef<HTMLDivElement>(null);
  const active = hydrated && enabled && !disabled;\n  const [posterColor, setPosterColor] = useState<string | null>(fallbackColor || null);\n  const posterColorRef = useRef<string | null>(fallbackColor || null);\n  const remoteColorRef = useRef<{ color: string; at: number } | null>(null);\n  useEffect(() => { posterColorRef.current = posterColor; }, [posterColor]);\n  useEffect(() => {\n    let cancelled = false;\n    setPosterColor(fallbackColor || null); posterColorRef.current = fallbackColor || null;\n    if (posterUrl) {\n      const img = new Image(); img.crossOrigin = "anonymous"; img.decoding = "async";\n      img.onload = () => { if (cancelled) return; try { const c = document.createElement("canvas"); c.width = 32; c.height = 32; const x = c.getContext("2d", { willReadFrequently: true }); if (!x) return; x.drawImage(img, 0, 0, 32, 32); const data = x.getImageData(0, 0, 32, 32).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 16) continue; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; } if (n) { const color = `rgb(${Math.round(r/n)} ${Math.round(g/n)} ${Math.round(b/n)})`; setPosterColor(color); posterColorRef.current = color; } } catch {} }; img.onerror = () => {}; img.src = posterUrl;\n    }\n    return () => { cancelled = true; };\n  }, [posterUrl, fallbackColor]);\n  const originsKey = (allowedMessageOrigins || []).join("|");\n  useEffect(() => { const allowed = originsKey ? originsKey.split("|") : []; const onMessage = (e: MessageEvent) => { if (e.origin !== window.location.origin && !allowed.includes(e.origin)) return; const d = e.data; if (!d || d.type !== "z-ambient-color") return; const { r, g, b } = d; if (![r, g, b].every((v) => typeof v === "number" && Number.isFinite(v))) return; remoteColorRef.current = { color: `rgb(${Math.max(0,Math.min(255,r))} ${Math.max(0,Math.min(255,g))} ${Math.max(0,Math.min(255,b))})`, at: Date.now() }; }; window.addEventListener("message", onMessage); return () => window.removeEventListener("message", onMessage); }, [originsKey]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    wrap.style.setProperty("--ambient-spread", `${ambientSpread(coverage).toFixed(2)}%`);
    wrap.style.setProperty("--ambient-blur", `${ambientBlur(coverage).toFixed(2)}px`);
  }, [coverage]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const hide = () => { wrap.dataset.ambientActive = "false"; };
    if (!active) { hide(); return; }

    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W; canvas.height = SAMPLE_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) { hide(); return; }

    let cancelled = false;
    let lastVideo: HTMLVideoElement | null = null;
    let lastSrc = "";
    let prev: [number, number, number] | null = null;
    const apply = (color: string, mode: string) => { wrap.style.setProperty("--ambient-color", color); wrap.dataset.ambientMode = mode; wrap.dataset.ambientActive = "true"; };\n    const applyFallback = () => { const color = posterColorRef.current; if (!color) return false; apply(color, "poster"); return true; };\n    const tick = () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible" || reducedMotion()) { hide(); return; }
      const video = videoRef?.current ?? wrap.querySelector("video");
      if (!video) { hide(); return; }
      if (video !== lastVideo) { lastVideo = video; lastSrc = ""; prev = null; }
      const src = video.currentSrc || video.src || "";
      if (src !== lastSrc) { lastSrc = src; prev = null; }
      if (video.paused || video.ended || video.readyState < 2 || video.videoWidth === 0) { hide(); return; }
      try {
        ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
        const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
        const count = data.length / 4;
        const target: [number, number, number] = [r / count, g / count, b / count];
        const mixed: [number, number, number] = prev
          ? [prev[0] + (target[0] - prev[0]) * .4, prev[1] + (target[1] - prev[1]) * .4, prev[2] + (target[2] - prev[2]) * .4]
          : target;
        prev = mixed;
        wrap.style.setProperty("--ambient-color", `rgb(${Math.round(mixed[0])} ${Math.round(mixed[1])} ${Math.round(mixed[2])})`);
        wrap.dataset.ambientActive = "true";
      } catch { hide(); }
    };
    tick();
    const id = window.setInterval(tick, INTERVAL_MS);
    return () => { cancelled = true; window.clearInterval(id); hide(); };
  }, [active, videoRef]);

  return <div ref={wrapRef} className={`watch-ambient-light ${className}`} style={style}>
    <div className="watch-ambient-glow" aria-hidden="true" />
    <div className="watch-ambient-content">{children}</div>
  </div>;
}
