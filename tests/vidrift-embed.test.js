import test from "node:test";
import assert from "node:assert/strict";
import { buildVidriftUrl } from "../src/player/servers.js";

test("builds an embedded Vidrift movie URL from a TMDB ID", () => {
  const url = new URL(buildVidriftUrl({ type: "movie", tmdbId: "550", title: "Fight Club" }));
  assert.equal(url.origin, "https://embed.vidrift.net");
  assert.equal(url.pathname, "/embed/movie/550");
  assert.equal(url.searchParams.get("title"), "Fight Club");
  assert.equal(url.searchParams.get("brandColor"), "#D0A839");
});

test("builds an embedded Vidrift TV URL for the selected season and episode", () => {
  const url = new URL(buildVidriftUrl({ type: "tv", tmdbId: "1399", season: 2, episode: 7, title: "Example Show" }));
  assert.equal(url.pathname, "/embed/tv/1399/2/7");
});

test("does not create a Vidrift URL for an invalid TMDB ID", () => {
  assert.equal(buildVidriftUrl({ type: "movie", tmdbId: "not-a-tmdb-id" }), null);
});
