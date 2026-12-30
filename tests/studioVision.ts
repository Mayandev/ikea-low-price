import { strict as assert } from "assert";
import { analyzePixels, distance, swatch } from "../src/studioVision";

function photo(
  rgb: (x: number, y: number) => number[],
  width = 96,
  height = 72
) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([...rgb(x, y), 255], (y * width + x) * 4);
    }
  }
  return analyzePixels({ width, height, data });
}

const black = [0, 0, 0];
const white = [255, 255, 255];
const wood = [180, 131, 76];

for (const value of [0, 12, 238, 255]) {
  const solid = photo(() => [value, value, value]);
  assert.equal(solid.palette.length, 1);
  assert(Math.abs(solid.brightness - value / 255) < 1e-6);
  assert.equal(solid.centerX, 0.5);
  assert.equal(solid.groundY, 0.82);
  assert.equal(solid.confidence, 0);
}

// A well defined wall and floor, with a stray hot pixel and an accent.
const room = (x: number, y: number) =>
  y > 42 ? wood : x < 8 ? [32, 86, 176] : x === 8 && y === 0 ? black : white;
const result = photo(room);
assert.deepEqual(result, photo(room));
assert.deepEqual(result.palette, ["#ffffff", "#b4834c", "#2056b0"]);
const wall = swatch(result.palette[0]);
assert(distance(wall, swatch("#efefef")) < distance(wall, swatch("#222222")));
assert(Math.abs(result.groundY - (43 / 72 + 0.14)) < 0.01);
assert(result.confidence > 0.9 && result.confidence <= 1);

function clutter(x: number, y: number) {
  return x < 42 && y > 25 ? ((x + y) % 2 ? black : white) : wood;
}
assert(photo(clutter).centerX > 0.55);
assert(photo((x, y) => clutter(95 - x, y)).centerX < 0.45);

// Portrait, landscape, and tiny crops do not yield unusable coordinates.
for (const [w, h] of [
  [40, 160],
  [160, 32],
  [16, 16],
  [1, 1],
]) {
  const crop = photo(clutter, w, h);
  assert(crop.palette.length >= 1 && crop.palette.length <= 5);
  assert(crop.centerX >= 0.3 && crop.centerX <= 0.7);
  assert(crop.groundY >= 0.68 && crop.groundY <= 0.9);
  assert(crop.confidence >= 0 && crop.confidence <= 1);
}
assert.throws(() =>
  analyzePixels({ width: 1, height: 1, data: new Uint8ClampedArray() })
);
