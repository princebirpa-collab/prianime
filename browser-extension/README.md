# PRI-ANI Live Ambilight (Chrome / Edge)

This optional extension samples the **visible player rectangle from a local browser tab capture** and applies a changing colour glow around the player. This avoids reading a third-party iframe's video element directly, which commonly fails because of cross-origin canvas restrictions.

## Install

1. Download or clone the PRI-ANI repository.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and choose the `browser-extension` folder.
5. Open or reload a PRI-ANI player page.
6. Click the PRI-ANI Ambilight extension icon and choose **Enable live Ambilight**.
7. Start playback. Keep the tab open and visible while sampling.

## How it works

- A user click starts Chrome's tab-capture stream for the active PRI-ANI tab.
- An offscreen extension document crops the visible player area and samples its colours locally.
- Only averaged RGB values are sent to the PRI-ANI page to draw the glow.
- The extension does not upload, store, or transmit the captured video/audio. Audio capture is disabled.

## Limits

- This is a tab-capture effect, not a provider iframe decoder. Protected/DRM video, browser capture restrictions, hidden/background tabs, or a browser policy may result in a black or unavailable capture.
- The player must be visible in the active PRI-ANI tab. The extension cannot sample a separate popup window or another tab.
- It requires a Chromium browser that supports Manifest V3 offscreen documents and tab capture.
- Playback itself does not depend on the extension. Disable or remove the extension at any time.

## Privacy

Capture is started only after the user clicks the extension button. Sampling and colour averaging happen locally in the browser. No network request is made by the extension and no video frames are saved.
