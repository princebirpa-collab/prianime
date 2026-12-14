const status = document.getElementById("status");
const start = document.getElementById("start");
const stop = document.getElementById("stop");

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith("https://pri-ani-anime.vercel.app/")) {
    throw new Error("Open the PRI-ANI website player first.");
  }
  return tab;
}

start.addEventListener("click", async () => {
  start.disabled = true;
  status.textContent = "Starting tab capture…";
  try {
    const tab = await activeTab();
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (!contexts.length) {
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["USER_MEDIA"],
        justification: "Sample the visible PRI-ANI player region locally to create live video-colour ambience."
      });
    }
    await chrome.runtime.sendMessage({ type: "PRI_AMBI_START", tabId: tab.id, streamId });
    status.textContent = "Live capture started. Play a video to see its colours around the player.";
  } catch (error) {
    status.textContent = error?.message || "Could not start capture. Check extension permissions and reload the player tab.";
  } finally {
    start.disabled = false;
  }
});

stop.addEventListener("click", async () => {
  try {
    const tab = await activeTab();
    await chrome.runtime.sendMessage({ type: "PRI_AMBI_STOP", tabId: tab.id });
    status.textContent = "Ambilight stopped.";
  } catch (error) {
    status.textContent = error?.message || "Could not stop Ambilight.";
  }
});
