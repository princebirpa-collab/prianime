const video = document.getElementById("capture");
const canvas = document.createElement("canvas");
canvas.width = 32;
canvas.height = 18;
const ctx = canvas.getContext("2d", { willReadFrequently: true });
let stream = null;
let tabId = null;
let crop = null;
let raf = 0;
let lastSent = 0;

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "PRI_AMBI_START") startCapture(message);
  if (message?.type === "PRI_AMBI_STOP" && (tabId === message.tabId || message.tabId == null)) stopCapture();
  if (message?.type === "PRI_AMBI_RECT" && message.tabId === tabId) crop = message.rect;
});

async function startCapture(message) {
  stopCapture();
  tabId = message.tabId;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: "tab",
          chromeMediaSourceId: message.streamId,
          maxFrameRate: 15
        }
      }
    });
    video.srcObject = stream;
    await video.play();
    sample();
  } catch (error) {
    chrome.tabs.sendMessage(tabId, { type: "PRI_AMBI_ERROR", message: error?.message || "Tab capture failed." }).catch(() => {});
    stopCapture();
  }
}

function sample() {
  raf = requestAnimationFrame(sample);
  if (!stream || video.readyState < 2 || !crop || !crop.width || !crop.height) return;
  const now = performance.now();
  if (now - lastSent < 110) return;
  lastSent = now;
  const sx = video.videoWidth / crop.viewportWidth;
  const sy = video.videoHeight / crop.viewportHeight;
  const x = Math.max(0, crop.left * sx);
  const y = Math.max(0, crop.top * sy);
  const width = Math.max(1, Math.min(video.videoWidth - x, crop.width * sx));
  const height = Math.max(1, Math.min(video.videoHeight - y, crop.height * sy));
  try {
    ctx.drawImage(video, x, y, width, height, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      if (pixels[i + 3] < 100 || brightness < 10) continue;
      r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; count++;
    }
    if (!count) return;
    chrome.tabs.sendMessage(tabId, {
      type: "PRI_AMBI_COLOR",
      rgb: { r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count) }
    }).catch(() => {});
  } catch {}
}

function stopCapture() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null;
  video.pause();
  video.srcObject = null;
  if (tabId != null) chrome.tabs.sendMessage(tabId, { type: "PRI_AMBI_CLEAR" }).catch(() => {});
  tabId = null;
  crop = null;
}

