(() => {
  "use strict";
  const MARKER = "__PRI_ANI_LIVE_AMBILIGHT__";
  const ALLOWED = new Set([
    "https://pri-ani-anime.vercel.app","https://embed.theogpiratebot.to",
    "https://player.videasy.ws","https://0vidads.top","https://tgvidx.lovable.app",
    "https://zxcstream.cc","https://vidfast.vc","https://nxsha.space",
    "https://ravok.buzz","https://player.abyssplayer.com","https://cybervynx.com",
    "https://embed.thugtv.cc","https://embed.vidrift.net"
  ]);
  const isTop = window === window.top;
  const canvas = document.createElement("canvas");
  canvas.width = 24;
  canvas.height = 14;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  let activeVideo = null;
  let lastSent = 0;
  let lastColour = "";
  const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)));

  function chooseVideo() {
    const videos = [...document.querySelectorAll("video")];
    return videos
      .filter((video) => video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0)
      .filter((video) => {
        const rect = video.getBoundingClientRect();
        const style = getComputedStyle(video);
        return rect.width > 120 && rect.height > 70 && style.display !== "none" && style.visibility !== "hidden";
      })
      .sort((a, b) => {
        const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
        return (br.width * br.height) - (ar.width * ar.height);
      })[0] || null;
  }

  function sendColour(video) {
    if (!context || !video) return;
    try {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let red = 0, green = 0, blue = 0, weight = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3] / 255;
        if (alpha < 0.2) continue;
        red += pixels[i] * alpha;
        green += pixels[i + 1] * alpha;
        blue += pixels[i + 2] * alpha;
        weight += alpha;
      }
      if (!weight) return;
      const rgb = { r: clamp(red / weight), g: clamp(green / weight), b: clamp(blue / weight) };
      const key = rgb.r + "," + rgb.g + "," + rgb.b;
      if (key === lastColour && Date.now() - lastSent < 650) return;
      lastColour = key;
      lastSent = Date.now();
      const message = { [MARKER]: true, rgb, sampledAt: lastSent };
      if (isTop) {
        applyToLocalVideo(video, rgb);
      } else {
        window.parent.postMessage(message, "*");
      }
    } catch {
      // A provider that streams video from a non-CORS origin can taint canvas.
      // In that case the extension leaves the frame untouched instead of faking colours.
    }
  }

  function applyToLocalVideo(video, rgb) {
    const shadow = `0 0 18px 5px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, .48), 0 0 42px 14px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, .34), 0 0 76px 26px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, .2)`;
    video.style.setProperty("box-shadow", shadow, "important");
    video.dataset.priAmbilight = "live";
  }

  function handleMessage(event) {
    if (!event.data || event.data[MARKER] !== true || !event.source) return;
    if (isTop) {
      const frame = [...document.querySelectorAll("iframe")].find((item) => item.contentWindow === event.source);
      if (!frame) return;
      const frameOrigin = (() => { try { return new URL(frame.src).origin; } catch { return ""; } })();
      if (!ALLOWED.has(frameOrigin) || !ALLOWED.has(event.origin)) return;
      const { r, g, b } = event.data.rgb || {};
      if (![r, g, b].every((value) => Number.isFinite(value) && value >= 0 && value <= 255)) return;
      const shadow = `0 0 18px 5px rgba(${r}, ${g}, ${b}, .5), 0 0 42px 14px rgba(${r}, ${g}, ${b}, .34), 0 0 82px 28px rgba(${r}, ${g}, ${b}, .22)`;
      frame.style.setProperty("box-shadow", shadow, "important");
      frame.dataset.priAmbilight = "live";
      document.documentElement.dataset.priAmbilightReady = "true";
      return;
    }
    if (event.source !== window) {
      window.parent.postMessage(event.data, "*");
    }
  }

  window.addEventListener("message", handleMessage);
  if (isTop) {
    document.documentElement.dataset.priAmbilightExtension = "installed";
  }
  const timer = window.setInterval(() => {
    const video = chooseVideo();
    if (!video) { activeVideo = null; return; }
    activeVideo = video;
    if (!video.paused && !video.ended) sendColour(video);
  }, 220);
  window.addEventListener("pagehide", () => window.clearInterval(timer), { once: true });
})();
