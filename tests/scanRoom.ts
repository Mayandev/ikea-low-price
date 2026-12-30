import { strict as assert } from "assert";
import { scanFloor } from "../src/scanRoom";

const p = (x: number, z: number, y = -1.2) => ({ x, y, z });
const a = p(1, -2);
const b = p(4, -2, -1.22);

assert.deepEqual(scanFloor([]), {});
assert.deepEqual(scanFloor([a]), {});
assert.deepEqual(scanFloor([a, b]), { w: 300 });
assert.deepEqual(scanFloor([a, b, p(4, 1.5)]), {
  w: 300,
  d: 350,
  fourth: p(1, 1.5),
});
// The local origin and the direction of travel do not affect the result.
assert.deepEqual(scanFloor([a, b, p(4, -5.5)]), {
  w: 300,
  d: 350,
  fourth: p(1, -5.5),
});
const rotated = scanFloor([p(0, 0), p(3, 4), p(-1, 7)]);
assert.deepEqual(rotated, { w: 500, d: 500, fourth: p(-4, 3) });
// Small out-of-square errors cannot pad room dimensions.
assert.equal(scanFloor([a, b, p(4.2, 0.009)]).d, 200);
assert.equal(scanFloor([a, b, p(5, 1)]).error, "angle");
assert.equal(scanFloor([a, b, a]).error, "angle");
assert.equal(scanFloor([a, a]).error, "size");
assert.equal(scanFloor([a, b, b]).error, "size");
assert.equal(scanFloor([a, p(1.999, -2)]).error, "size");
assert.equal(scanFloor([a, p(16, -2)]).w, 1500);
assert.equal(scanFloor([a, b, p(4, 13.01)]).error, "size");
assert.equal(scanFloor([a, p(4, -2, -1)]).error, "level");
assert.equal(scanFloor([a, b, p(4, 1, -1.17)]).error, "level");
assert.equal(scanFloor([a, b, p(Infinity, -5)]).error, "level");
