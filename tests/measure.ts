import { strict as assert } from "assert";
import { Point, stableHit, spanCm, project } from "../src/measure";

const origin = { x: 0, y: 0, z: 0 };
assert.equal(spanCm("w", origin, { x: 0.24, y: 0, z: 0.32 }), 40);
assert.equal(spanCm("d", origin, { x: 0, y: 0.015, z: -0.399 }), 39);
assert.equal(spanCm("w", origin, { x: 0.4, y: 0.12, z: 0 }), undefined);
assert.equal(spanCm("w", origin, { x: 0.05, y: 0.03, z: 0 }), undefined);
assert.equal(spanCm("h", origin, { x: 0, y: -0.455, z: 0 }), 45);
assert.equal(spanCm("h", origin, { x: 0.3, y: -0.45, z: 0 }), undefined);
assert.equal(spanCm("h", origin, origin), undefined);
assert.equal(spanCm("d", origin, { x: NaN, y: 0, z: 0 }), undefined);

const samples: Point[] = [];
for (let n = 0; n < 6; n++) assert.equal(stableHit(samples, origin), undefined);
assert.deepEqual(stableHit(samples, origin), origin);
assert.equal(stableHit(samples, { x: 0.5, y: 0, z: 0 }), undefined);
assert.equal(stableHit(samples, { x: 0.5, y: NaN, z: 0 }), undefined);
assert.equal(stableHit(samples), undefined);
assert.equal(samples.length, 0);

const identity = new Float32Array([
  1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
]);
const view = {
  projectionMatrix: new Float32Array([
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.1, 0,
  ]),
  transform: { inverse: { matrix: identity } },
};
assert.deepEqual(project(view, { x: 1, y: 1, z: -2 }), { x: "75%", y: "25%" });
assert.equal(project(view, { x: 1, y: 1, z: 2 }), undefined);
identity[12] = -1;
assert.deepEqual(project(view, { x: 1, y: 0, z: -2 }), { x: "50%", y: "50%" });
