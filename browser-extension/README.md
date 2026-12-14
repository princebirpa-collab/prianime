# PRI-ANI Live Ambilight (Chrome extension)

This is a small, user-installed companion for the PRI-ANI player. It uses the video-frame sampling approach popularized by [WesselKroos/youtube-ambilight](https://github.com/WesselKroos/youtube-ambilight), adapted for PRI-ANI's supported embedded-player origins. This implementation is original and does not bundle the upstream extension.

## Install (Chrome / Edge)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Choose **Load unpacked**.
4. Select this `browser-extension` folder from the PRI-ANI repository.
5. Reload the PRI-ANI player tab and start a video.

## What it does

- Samples a small downscaled canvas from a playing HTML5 video in a supported provider frame.
- Sends only averaged RGB colour values to the parent frame; it does not send video, audio, URLs, or watch history.
- Applies a soft live-colour shadow around the matching player iframe.
- Checks the frame origin against the provider allowlist before applying the effect.

## Important limits

- The extension only runs on the PRI-ANI site and the provider origins listed in `manifest.json`.
- A provider must expose an HTML5 `<video>` element to the page. Canvas sampling can still be blocked by cross-origin media/CORS rules; when sampling fails, no fake poster glow is shown.
- DRM-protected, canvas-rendered, nested third-party, or otherwise inaccessible players may not expose sampleable frames. Support is provider-specific.
- The website's normal playback continues to work without this extension. The extension is optional and does not change server selection or playback URLs.

## Privacy

Sampling happens locally in the browser. The extension does not make network requests and does not store sampled frames or colours.
