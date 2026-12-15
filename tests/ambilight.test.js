import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAmbilightColors, getAmbilightCanvasSize } from "../src/player/ambilight.js";

test("accepts exactly four valid provider edge colours", () => {
  assert.deepEqual(normalizeAmbilightColors({
    top: "#Aa0011", right: "#00BB22", bottom: "#0000CC", left: "#123456",
  }), {
    top: "#aa0011", right: "#00bb22", bottom: "#0000cc", left: "#123456",
  });
});

test("rejects incomplete or unsafe provider colour payloads", () => {
  assert.equal(normalizeAmbilightColors({ top: "#ffffff" }), null);
  assert.equal(normalizeAmbilightColors({ top: "red", right: "#ffffff", bottom: "#ffffff", left: "#ffffff" }), null);
  assert.equal(normalizeAmbilightColors(null), null);
});

test("sizes the sampling canvas proportionally and caps its width", () => {
  assert.deepEqual(getAmbilightCanvasSize(1920, 1080), { width: 640, height: 360 });
  assert.deepEqual(getAmbilightCanvasSize(320, 240), { width: 320, height: 240 });
  assert.deepEqual(getAmbilightCanvasSize(0, 0), { width: 1, height: 1 });
});
