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
  children, videoRef, className = "", style, disabled = false,
}: {
  children: ReactNode;
  videoRef?: RefObject<HTMLVideoElement | null>;
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
}) {
  const { enabled, coverage, hydrated } = useAmbientPrefs();
  const wrapRef = useRef<HTMLDivElement>(null);
  const active = hydrated && enabled && !disabled;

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
    const tick = () => {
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
