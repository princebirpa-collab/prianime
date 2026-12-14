(() => {
  "use strict";
  if (window !== window.top || window.__PRI_AMBI_CONTENT__) return;
  window.__PRI_AMBI_CONTENT__ = true;

  let target = null;
  let targetFrame = null;
  let lastRectKey = "";
  let lastRgb = "";

  function findPlayer() {
    const frames = [...document.querySelectorAll("iframe")].filter((frame) => {
      const rect = frame.getBoundingClientRect();
      const style = getComputedStyle(frame);
      return rect.width > 220 && rect.height > 120 && style.display !== "none" && style.visibility !== "hidden";
    }).sort((a, b) => {
      const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
      return br.width * br.height - ar.width * ar.height;
    });
    const videos = [...document.querySelectorAll("video")].filter((video) => {
      const rect = video.getBoundingClientRect();
      return rect.width > 220 && rect.height > 120;
    }).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
    const frame = frames[0] || null;
    const video = videos[0] || null;
    targetFrame = frame;
    target = frame || video;
    return target;
  }

  function sendRect() {
    const element = findPlayer();
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const next = {
      left: Math.max(0, rect.left), top: Math.max(0, rect.top),
      width: rect.width, height: rect.height,
      viewportWidth: window.innerWidth, viewportHeight: window.innerHeight
    };
    const key = Object.values(next).map((value) => Math.round(value)).join(":");
    if (key === lastRectKey) return;
    lastRectKey = key;
    chrome.runtime.sendMessage({ type: "PRI_AMBI_RECT", rect: next }).catch(() => {});
  }

  function applyColour(rgb) {
    if (!target || !rgb) return;
    const { r, g, b } = rgb;
    if (![r, g, b].every((value) => Number.isFinite(value) && value >= 0 && value <= 255)) return;
    const key = [r, g, b].join(",");
    if (key === lastRgb) return;
    lastRgb = key;
    const shadow = `0 0 18px 5px rgba(${r},${g},${b},.48), 0 0 42px 14px rgba(${r},${g},${b},.34), 0 0 76px 26px rgba(${r},${g},${b},.22)`;
    const shell = target.closest("section") || target.parentElement;
    if (shell) {
      shell.style.setProperty("filter", `drop-shadow(0 0 14px rgba(${r},${g},${b},.52)) drop-shadow(0 0 34px rgba(${r},${g},${b},.3))`, "important");
      shell.dataset.priAmbilight = "live";
    }
    target.style.setProperty("box-shadow", shadow, "important");
    target.dataset.priAmbilight = "live";
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "PRI_AMBI_COLOR") applyColour(message.rgb);
    if (message?.type === "PRI_AMBI_CLEAR") {
      const shell = target?.closest("section") || target?.parentElement;
      shell?.style.removeProperty("filter");
      target?.style.removeProperty("box-shadow");
      if (shell) delete shell.dataset.priAmbilight;
      if (target) delete target.dataset.priAmbilight;
      lastRgb = "";
    }
    if (message?.type === "PRI_AMBI_ERROR") {
      console.warn("[PRI-ANI Ambilight]", message.message);
    }
  });

  sendRect();
  window.setInterval(sendRect, 350);
  window.addEventListener("resize", sendRect, { passive: true });
  window.addEventListener("scroll", sendRect, { passive: true, capture: true });
})();
