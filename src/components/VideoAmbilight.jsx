import { useEffect, useRef, useState } from "react";

const SAMPLE_WIDTH = 32;
const SAMPLE_HEIGHT = 18;
const SAMPLE_INTERVAL_MS = 120;

export default function VideoAmbilight({ targetRef, shellRef }) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const streamRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const frameRef = useRef(0);
  const lastSampleRef = useRef(0);

  const clearGlow = () => {
    shellRef.current?.style.removeProperty("filter");
    shellRef.current?.removeAttribute("data-pri-ambilight");
  };

  const stopCapture = (updateUi = true) => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    videoRef.current = null;
    canvasRef.current = null;
    clearGlow();
    if (updateUi) setActive(false);
  };

  useEffect(() => () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    shellRef.current?.style.removeProperty("filter");
    shellRef.current?.removeAttribute("data-pri-ambilight");
  }, [shellRef]);

  const startCapture = async () => {
    setError("");
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("This browser does not support tab capture. Try an updated Chrome or Edge browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 12, max: 15 } },
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      const displaySurface = track?.getSettings?.().displaySurface;
      if (displaySurface && displaySurface !== "browser") {
        stream.getTracks().forEach((item) => item.stop());
        setError("Choose the PRI-ANI browser tab in the share picker, not the full screen or another window.");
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
      if (!context) throw new Error("Could not start the colour sampler.");

      streamRef.current = stream;
      videoRef.current = video;
      canvasRef.current = canvas;
      track.addEventListener("ended", () => stopCapture(), { once: true });
      lastSampleRef.current = 0;
      setActive(true);

      const sample = (timestamp) => {
        frameRef.current = requestAnimationFrame(sample);
        if (timestamp - lastSampleRef.current < SAMPLE_INTERVAL_MS) return;
        const target = targetRef.current;
        const shell = shellRef.current;
        if (!target || !shell || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

        const rect = target.getBoundingClientRect();
        const left = Math.max(0, rect.left);
        const top = Math.max(0, rect.top);
        const right = Math.min(window.innerWidth, rect.right);
        const bottom = Math.min(window.innerHeight, rect.bottom);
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
          let red = 0, green = 0, blue = 0, count = 0;
          for (let index = 0; index < pixels.length; index += 4) {
            const brightness = (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
            if (pixels[index + 3] < 100 || brightness < 9) continue;
            red += pixels[index];
            green += pixels[index + 1];
            blue += pixels[index + 2];
            count += 1;
          }
          if (!count) return;

          const r = Math.round(red / count);
          const g = Math.round(green / count);
          const b = Math.round(blue / count);
          shell.style.setProperty(
            "filter",
            `drop-shadow(0 0 16px rgba(${r},${g},${b},.52)) drop-shadow(0 0 42px rgba(${r},${g},${b},.34)) drop-shadow(0 0 76px rgba(${r},${g},${b},.2))`,
          );
          shell.dataset.priAmbilight = "live";
          lastSampleRef.current = timestamp;
        } catch {
          setError("The browser is blocking video-frame sampling for this playback. Live glow is unavailable on this source.");
          stopCapture();
        }
      };

      frameRef.current = requestAnimationFrame(sample);
    } catch (captureError) {
      if (captureError?.name === "NotAllowedError") {
        setError("Tab sharing was cancelled. Allow sharing and choose the PRI-ANI tab to enable live glow.");
      } else {
        setError(captureError?.message || "Could not start live Ambilight in this browser.");
      }
      stopCapture();
    }
  };

  return (
    <section className="mb-3 border-b border-white/10 pb-3" aria-label="Live video ambience">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[.2em] text-white/40">Live Ambilight</p>
          <p className="mt-1 text-xs text-white/65">Real-time colour glow · no extension required</p>
          <p className="mt-1 text-[10px] leading-4 text-white/35">Click enable, then choose this PRI-ANI tab in your browser's share picker.</p>
        </div>
        {active ? (
          <button type="button" onClick={() => stopCapture()} className="rounded-full border border-red-400/40 px-3 py-2 text-[10px] font-semibold text-red-200 hover:bg-red-400/10">Stop Ambilight</button>
        ) : (
          <button type="button" onClick={startCapture} className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[10px] font-semibold text-amber-100 hover:bg-amber-400/20">Enable Live Ambilight</button>
        )}
      </div>
      {active && <p role="status" className="mt-2 text-[10px] text-emerald-300/80">Live tab capture is active. Glow updates from the visible player frame.</p>}
      {error && <p role="status" className="mt-2 text-[10px] leading-4 text-amber-200/80">{error}</p>}
    </section>
  );
}
