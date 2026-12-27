import test from "node:test";
import assert from "node:assert/strict";
import { buildTasteProfile, scoreAnimeForTaste, rankForTaste } from "../src/lib/tasteEngine.js";

test("empty library has no personalized taste and keeps default experience", () => {
  const profile = buildTasteProfile();
  assert.equal(profile.hasTaste, false);
  assert.deepEqual(profile.genres, []);
});

test("favorites and history build a genre taste profile", () => {
  const profile = buildTasteProfile([{ title: "A", genres: ["Action", "Fantasy"] }], [{ title: "B", genres: ["Action"] }]);
  assert.equal(profile.hasTaste, true);
  assert.deepEqual(profile.genres, ["action", "fantasy"]);
});

test("ranking boosts shared genres and avoids already saved title", () => {
  const profile = buildTasteProfile([{ title: "Saved", genres: ["Action"] }]);
  const items = [{ id: 1, display: "Unrelated", genres: ["Comedy"] }, { id: 2, display: "Action Pick", genres: ["Action"] }, { id: 3, display: "Saved", genres: ["Action"] }];
  assert.ok(scoreAnimeForTaste(items[1], profile) > scoreAnimeForTaste(items[0], profile));
  assert.equal(rankForTaste(items, profile)[0].display, "Action Pick");
});
