import { useEffect, useState } from "react";

// Native <video> frames are sampled locally. Cross-origin iframe providers can
// opt in by posting { type: "pri-ambilight:colors", colors: { top, right,
// bottom, left } } to the parent; each value must be a #RRGGBB colour.
const EMPTY = { top: "", right: "", bottom: "", left: "" };
const HEX = /^#[0-9a-f]{6}$/i;
const PROVIDER_ORIGINS = new Set([
  "https://embed.theogpiratebot.to",
  "https://tgvidx.lovable.app",
  "https://embed.thugtv.cc",
  "https://embed.vidrift.net",
  "https://player.videasy.ws",
  "https://0vidads.top",
  "https://zxcstream.cc",
  "https://vidfast.vc",
  "https://nxsha.space",
  "https://ravok.buzz",
]);

function average(data, width, height, region) {
  let red = 0, green = 0, blue = 0, count = 0;
  const [x0, y0, x1, y1] = region;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 32) continue;
      red += data[i]; green += data[i + 1]; blue += data[i + 2]; count += 1;
    }
  }
  if (!count) return "";
  const hex = [red, green, blue].map((v) => Math.round(v / count).toString(16).padStart(2, "0"));
  return "#" + hex.join("");
}

export default function VideoAmbilight({ shellRef, frameRef, sourceKey = "" }) {
  const [colors, setColors] = useState(EMPTY);

  useEffect(() => {
    let raf = 0;
    let lastSample = 0;
    let active = true;
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 18;
    const context = canvas.getContext("2d", { willReadFrequently: true });

    const sample = (now) => {
      if (!active) return;
      raf = window.requestAnimationFrame(sample);
      if (now - lastSample < 160) return;
      lastSample = now;

      // Only sample a real video element that the page is allowed to read.
      const videos = Array.from(document.querySelectorAll("video"));
      const video = videos.find((item) =>
        item.readyState >= 2 && !item.paused && item.videoWidth > 0 &&
        (!shellRef?.current || shellRef.current.contains(item))
      );
      if (!video || !context) return;
      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const next = {
          top: average(pixels, 32, 18, [0, 0, 32, 4]),
          right: average(pixels, 32, 18, [24, 0, 32, 18]),
          bottom: average(pixels, 32, 18, [0, 14, 32, 18]),
          left: average(pixels, 32, 18, [0, 0, 8, 18]),
        };
        if (Object.values(next).some(Boolean)) setColors(next);
      } catch {
        // A CORS-tainted video cannot be sampled; never substitute poster colours.
      }
    };
    raf = window.requestAnimationFrame(sample);
    return () => {
      active = false;
      window.cancelAnimationFrame(raf);
    };
  }, [shellRef]);

  useEffect(() => {
    const onProviderColors = (event) => {
      const frame = frameRef?.current;
      if (!frame || event.source !== frame.contentWindow) return;
      if (!PROVIDER_ORIGINS.has(event.origin)) return;
      const data = event.data;
      if (!data || data.type !== "pri-ambilight:colors" || !data.colors || typeof data.colors !== "object") return;
      const next = {};
      for (const side of ["top", "right", "bottom", "left"]) {
        const value = data.colors[side];
        if (typeof value !== "string" || !HEX.test(value)) return;
        next[side] = value;
      }
      setColors(next);
    };
    window.addEventListener("message", onProviderColors);
    return () => window.removeEventListener("message", onProviderColors);
  }, [frameRef]);

  if (!Object.values(colors).some(Boolean)) return null;
  const layer = (side, position, size) => ({
    position: "absolute",
    inset: "auto",
    [position]: "-12%",
    [side === "top" || side === "bottom" ? "left" : "top"]: "-8%",
    width: side === "top" || side === "bottom" ? "116%" : "116%",
    height: side === "top" || side === "bottom" ? "42%" : "42%",
    background: `radial-gradient(ellipse at center, ${colors[side]} 0%, transparent 70%)`,
    filter: "blur(42px)",
    opacity: 0.78,
    pointerEvents: "none",
  });

  return (
    <div className="pointer-events-none absolute inset-[-12%] -z-10 overflow-visible" aria-hidden="true" data-pri-ambilight="video">
      <div style={layer("top", "top")} />
      <div style={layer("right", "right")} />
      <div style={layer("bottom", "bottom")} />
      <div style={layer("left", "left")} />
    </div>
  );
}
