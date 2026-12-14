import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCinemaOsUrl,
  buildVidriftExactUrl,
  buildMediaProviderUrls,
  isValidMediaTmdbId,
} from "../src/player/mediaProviders.js";

test("movie 27205 builds the exact CinemaOS and VidRift URLs", () => {
  const input = { type: "movie", tmdbId: 27205 };
  assert.equal(buildCinemaOsUrl(input), "https://cinemaos.in/watch/movie/27205");
  assert.equal(buildVidriftExactUrl(input), "https://embed.vidrift.net/embed/movie/27205");
});

test("TV 1399 season 1 episode 1 builds the exact CinemaOS and VidRift URLs", () => {
  const input = { type: "tv", tmdbId: 1399, season: 1, episode: 1 };
  assert.equal(buildCinemaOsUrl(input), "https://cinemaos.in/watch/tv/1399?season=1&episode=1");
  assert.equal(buildVidriftExactUrl(input), "https://embed.vidrift.net/embed/tv/1399/1/1");
});

test("rejects invalid or unsafe TMDB IDs", () => {
  for (const tmdbId of ["0", "01", "-1", "1.5", "1234567890123", "9007199254740992", "bad"]) {
    assert.equal(isValidMediaTmdbId(tmdbId), false, String(tmdbId));
    assert.equal(buildMediaProviderUrls({ type: "movie", tmdbId }), null);
  }
});

test("rejects non-positive or non-integer TV episode coordinates", () => {
  for (const input of [
    { type: "tv", tmdbId: 1399, season: 0, episode: 1 },
    { type: "tv", tmdbId: 1399, season: 1, episode: 0 },
    { type: "tv", tmdbId: 1399, season: 1.5, episode: 1 },
    { type: "tv", tmdbId: 1399, season: 1, episode: 1.5 },
  ]) {
    assert.equal(buildMediaProviderUrls(input), null);
  }
});
