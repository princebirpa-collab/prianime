import { useEffect, useRef, useState } from "react";
import { getAmbilightCanvasSize, normalizeAmbilightColors } from "@/player/ambilight";

const SIDES = ["top", "right", "bottom", "left"];
const EMPTY = { top: "#000000", right: "#000000", bottom: "#000000", left: "#000000" };

function averageEdge(ctx, width, height, side) {
  const horizontal = side === "top" || side === "bottom";
  const length = horizontal ? width : height;
  const strip = Math.max(1, Math.floor((horizontal ? height : width) * 0.12));
  const x = side === "left" ? 0 : side === "right" ? width - strip : 0;
  const y = side === "top" ? 0 : side === "bottom" ? height - strip : 0;
  const pixels = ctx.getImageData(x, y, horizontal ? width : strip, horizontal ? strip : height).data;
  let red = 0, green = 0, blue = 0, count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    red += pixels[i]; green += pixels[i + 1]; blue += pixels[i + 2]; count++;
  }
  if (!count) return "#000000";
  const factor = 1.12;
  return "#" + [red, green, blue].map((value) =>
    Math.min(255, Math.round((value / count) * factor)).toString(16).padStart(2, "0")
  ).join("");
}

function glowStyle(side, color) {
  const horizontal = side === "top" || side === "bottom";
  const anchor = side === "top" ? "bottom" : side === "bottom" ? "top" : side === "left" ? "right" : "left";
  return {
    position: "absolute",
    [anchor]: "-22px",
    [horizontal ? "left" : "top"]: "4%",
    [horizontal ? "width" : "height"]: "92%",
    [horizontal ? "height" : "width"]: "42px",
    background: `linear-gradient(${horizontal ? (side === "top" ? "to top" : "to bottom") : (side === "left" ? "to left" : "to right")}, ${color}, transparent)`,
    filter: "blur(22px)",
    opacity: 0.95,
    transition: "background 100ms linear",
  };
}

export default function VideoAmbilight({ shellRef, frameRef, externalActive = false }) {
  const canvasRef = useRef(null);
  const [colors, setColors] = useState(EMPTY);
  const [active, setActive] = useState(false);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    let alive = true;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return undefined;

    const tick = (time) => {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      if (time - last < 100) return;
      last = time;
      const video = shellRef?.current?.querySelector("video");
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        setActive(false);
        return;
      }
      try {
        const size = getAmbilightCanvasSize(video.videoWidth, video.videoHeight);
        if (canvas.width !== size.width || canvas.height !== size.height) {
          canvas.width = size.width;
          canvas.height = size.height;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const next = {};
        for (const side of SIDES) next[side] = averageEdge(ctx, canvas.width, canvas.height, side);
        setColors(next);
        setActive(true);
      } catch {
        // Cross-origin media cannot be sampled unless its source permits CORS.
        setActive(false);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [shellRef]);

  useEffect(() => {
    const onMessage = (event) => {
      const frame = frameRef?.current;
      if (!frame || event.source !== frame.contentWindow) return;
      let expectedOrigin = "";
      try { expectedOrigin = new URL(frame.src).origin; } catch { return; }
      if (event.origin !== expectedOrigin) return;
      if (!event.data || event.data.type !== "pri-ambilight:colors") return;
      const valid = normalizeAmbilightColors(event.data.colors);
      if (valid) { setColors(valid); setActive(true); }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameRef]);

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-visible" aria-hidden="true"
      data-pri-ambilight={active ? "scene-colors" : externalActive ? "external-player-gold-fallback" : "waiting-for-readable-video"}>
      <canvas ref={canvasRef} className="hidden" />
      {(active || externalActive) && SIDES.map((side) => <div key={side} style={glowStyle(side, active ? colors[side] : "#D0A839")} />)}
    </div>
  );
}
