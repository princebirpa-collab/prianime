import { useEffect, useRef, useState } from "react";
import { getAmbilightCanvasSize, normalizeAmbilightColors } from "@/player/ambilight";

// Native video frames are sampled locally. A cross-origin iframe can only
// contribute colours when its provider explicitly posts the documented event.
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

const SIDES = ["top", "right", "bottom", "left"];

function edgeStyle(side, colors) {
  const horizontal = side === "top" || side === "bottom";
  const anchor = side === "top" ? "top" : side === "bottom" ? "bottom" : side === "left" ? "left" : "right";
  return {
    position: "absolute",
    [anchor]: "-12%",
    [horizontal ? "left" : "top"]: "-8%",
    width: "116%",
    height: "42%",
    background: `radial-gradient(ellipse at center, ${colors[side]} 0%, transparent 70%)`,
    filter: "blur(42px)",
    opacity: 0.82,
  };
}

export default function VideoAmbilight({ shellRef, frameRef, posterPath }) {
  const canvasRef = useRef(null);
  const [hasFrame, setHasFrame] = useState(false);
  const [providerColors, setProviderColors] = useState(null);

  useEffect(() => {
    let animationFrame = 0;
    let lastSample = 0;
    let alive = true;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true, desynchronized: true });
    if (!canvas || !context) return undefined;

    const sampleVideo = (timestamp) => {
      if (!alive) return;
      animationFrame = window.requestAnimationFrame(sampleVideo);
      if (timestamp - lastSample < 150) return;
      lastSample = timestamp;

      const video = shellRef?.current?.querySelector("video");
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        setHasFrame((current) => current ? false : current);
        return;
      }

      try {
        const size = getAmbilightCanvasSize(video.videoWidth, video.videoHeight);
        if (canvas.width !== size.width || canvas.height !== size.height) {
          canvas.width = size.width;
          canvas.height = size.height;
        }
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        setHasFrame((current) => current ? current : true);
      } catch {
        // Cross-origin media without CORS permission cannot be sampled.
        context.clearRect(0, 0, canvas.width, canvas.height);
        setHasFrame((current) => current ? false : current);
      }
    };

    animationFrame = window.requestAnimationFrame(sampleVideo);
    return () => {
      alive = false;
      window.cancelAnimationFrame(animationFrame);
    };
  }, [shellRef]);

  useEffect(() => {
    const onProviderColors = (event) => {
      const frame = frameRef?.current;
      if (!frame || event.source !== frame.contentWindow) return;
      if (!PROVIDER_ORIGINS.has(event.origin)) return;
      const payload = event.data;
      if (!payload || payload.type !== "pri-ambilight:colors") return;
      const normalized = normalizeAmbilightColors(payload.colors);
      if (normalized) setProviderColors(normalized);
    };
    window.addEventListener("message", onProviderColors);
    return () => window.removeEventListener("message", onProviderColors);
  }, [frameRef]);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-visible"
      aria-hidden="true"
      data-pri-ambilight="live-video"
    >
      {posterPath && !hasFrame && !providerColors && (
        <div className="absolute -inset-[12%] overflow-hidden" data-pri-ambilight="poster-fallback">
          <img
            src={posterPath}
            alt=""
            aria-hidden="true"
            className="h-full w-full scale-110 object-cover"
            style={{
              filter: "blur(48px) saturate(1.9) brightness(1.25)",
              opacity: 0.82,
            }}
          />
          <div className="absolute inset-0" style={{
            background: "radial-gradient(ellipse at center, transparent 12%, rgba(0,0,0,.28) 72%, rgba(0,0,0,.72) 100%)"
          }} />
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="absolute -inset-[7%] h-[114%] w-[114%] rounded-xl"
        style={{
          filter: "blur(50px) saturate(1.8) brightness(1)",
          transform: "scale(1.15)",
          opacity: hasFrame && !providerColors ? 0.96 : 0,
          transition: "opacity 180ms ease",
        }}
      />
      {providerColors && SIDES.map((side) => (
        <div key={side} style={edgeStyle(side, providerColors)} />
      ))}
    </div>
  );
}
