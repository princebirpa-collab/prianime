export const AMBILIGHT_SIDES = ["top", "right", "bottom", "left"];
const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

export function normalizeAmbilightColors(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const normalized = {};
  for (const side of AMBILIGHT_SIDES) {
    const colour = value[side];
    if (typeof colour !== "string" || !HEX_COLOUR.test(colour)) return null;
    normalized[side] = colour.toLowerCase();
  }
  return normalized;
}

export function getAmbilightCanvasSize(videoWidth, videoHeight) {
  const width = Number.isFinite(Number(videoWidth)) ? Math.max(0, Math.floor(Number(videoWidth))) : 0;
  const height = Number.isFinite(Number(videoHeight)) ? Math.max(0, Math.floor(Number(videoHeight))) : 0;
  if (!width || !height) return { width: 1, height: 1 };
  const scale = Math.min(1, 640 / width);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
