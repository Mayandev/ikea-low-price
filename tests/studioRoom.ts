import { strict as assert } from "assert";
import dimensions from "../data/dimensions.json";
import {
  StudioPlan,
  studioPieces,
  studioPlans,
  studioMinimum,
} from "../src/studioPlans";
import {
  arrange,
  roomConstraints,
  fitsAt,
  readRoom,
  sampleRoom,
  validRoom,
} from "../src/studioRoom";

assert.ok(validRoom({ w: 100, d: 100, h: 100 }));
assert.ok(validRoom({ w: 1500, d: 1500, h: 600 }));
for (const bad of [
  { w: 99 },
  { d: 1501 },
  { h: 601 },
  { h: NaN },
  { d: Infinity },
]) {
  assert.ok(!validRoom({ ...sampleRoom, ...bad }));
}

// Wall measurements are in metres. The returned envelope is in centimetres,
// and is invariant to a translated, rotated and arbitrarily ordered scan.
const schema = "furniradar-room-v1";
const points = [
  [0, 0],
  [3.4, 0],
  [3.4, 2.6],
  [0, 2.6],
].map(([x, z]) => [10 + 0.8 * x - 0.6 * z, -12 + 0.6 * x + 0.8 * z]);
const walls = points.map((start, i) => ({
  start,
  end: points[(i + 1) % 4],
  height: i === 0 ? 2.48 : 2.5,
}));
const expected = { w: 340, d: 260, h: 250 };
assert.deepEqual(readRoom({ schema, walls }), expected);
assert.deepEqual(readRoom({ schema, walls: walls.slice(0, 3) }), expected);

// RoomPlan encodes each wall relative to its centre in a column-major matrix.
const apple = walls.map(({ start: [x, z], end: [u, v], height }) => {
  const width = Math.hypot(u - x, v - z);
  const dx = (u - x) / width,
    dz = (v - z) / width;
  return {
    dimensions: [width, height, 0.1],
    transform: [
      [dx, 0, dz, 0],
      [0, 1, 0, 0],
      [-dz, 0, dx, 0],
      [(x + u) / 2, height / 2, (z + v) / 2, 1],
    ],
  };
});
assert.deepEqual(
  readRoom({ walls: apple.slice().reverse(), objects: [{}] }),
  expected
);
assert.deepEqual(
  readRoom({
    walls: apple.map((w) => ({ ...w, transform: w.transform.flat() })),
  }),
  expected
);
for (const invalid of [
  undefined,
  {},
  { walls },
  { schema: "unknown", walls },
  { schema, walls: walls.slice(0, 2) },
  { schema, walls: Array(257).fill(walls[0]) },
  { schema, walls: [...walls, { ...walls[0], end: points[0] }] },
  { schema, walls: [...walls, { ...walls[0], height: 7 }] },
  { schema, walls: [...walls, { ...walls[0], start: [NaN, 0] }] },
  { schema, walls: [...walls, { ...walls[0], start: [80, 0] }] },
  { walls: [...apple, { ...apple[0], transform: [1, 2] }] },
  { walls: [...apple, { ...apple[0], transform: Array(16).fill(0) }] },
])
  assert.equal(readRoom(invalid), undefined);

// Use the same measured article dimensions as the 3D viewer. Synthetic prices
// keep geometry tests independent of the current market's availability.
function plan(...ids: (keyof typeof dimensions)[]): StudioPlan {
  const articles = ids.map((id) => {
    const [w, d, h] = dimensions[id];
    return {
      id,
      name: id,
      label: "",
      image: "",
      type: "",
      category: "",
      deType: "",
      size: { w, d, h },
      offers: [{ key: "cn" as const, price: 1, unit: "", cny: 1 }],
    };
  });
  const items = studioPieces(articles, "cn");
  assert.equal(items.length, ids.length);
  return { key: ids.join("+"), items, total: items.length };
}

const lounge = plan("00488821", "80576319", "10483880");
const layout = arrange(sampleRoom, lounge);
assert.ok(layout);
assert.equal(layout.length, 3);
layout.forEach((p, i) => {
  assert.equal(p.piece, lounge.items[i]);
  assert.ok(fitsAt(sampleRoom, p, layout));
});
const [sofa, side, shelf] = layout;
assert.ok(!fitsAt(sampleRoom, { ...side, x: sofa.x, z: sofa.z }, layout));
assert.ok(!fitsAt(sampleRoom, { ...side, x: 0 }, layout));
assert.ok(!fitsAt(sampleRoom, { ...side, z: Infinity }, layout));
assert.ok(!fitsAt({ ...sampleRoom, h: 159 }, shelf, []));
assert.ok(
  fitsAt(
    sampleRoom,
    { ...side, x: sofa.x + (sofa.w + side.w) / 2, z: sofa.z },
    [sofa]
  )
);
assert.equal(arrange({ ...sampleRoom, h: 159 }, lounge), undefined);
assert.equal(arrange({ w: 100, d: 100, h: 250 }, lounge), undefined);
assert.equal(arrange(sampleRoom, { ...lounge, items: [] }), undefined);
assert.equal(
  arrange(sampleRoom, { ...lounge, items: lounge.items.slice(0, 1) }),
  undefined
);

// A 110 x 67 table and a 40 x 40 stool fit along the adjacent wall only.
// A second rotation of the chair centre would put it outside the room.
const dining = plan("s29420393", "30184050");
const narrow = { w: 107, d: 180, h: 250 };
const rotated = arrange(narrow, dining);
assert.ok(rotated);
assert.deepEqual(
  rotated.map(({ turn }) => turn),
  [1, 3]
);
assert.equal(rotated[0].z, rotated[1].z);
assert.equal(rotated[0].w, 67);
assert.equal(rotated[0].d, 110);
for (const p of rotated) assert.ok(fitsAt(narrow, p, rotated));
assert.equal(arrange({ ...narrow, w: 106 }, dining), undefined);

// Branch pruning cannot reject a valid orientation, change a tie-break,
// discard a lock, or turn a tight-budget pair into a more expensive set.
const sideways = roomConstraints(narrow);
assert(sideways.canPair(dining.items[0], dining.items[1]));
assert(
  !roomConstraints({ ...narrow, w: 106 }).canPair(
    dining.items[0],
    dining.items[1]
  )
);
const fixtures = plan("00488821", "10489009", "80576319", "10483880").items.map(
  (p) => p.product
);
for (const room of [
  sampleRoom,
  { w: 135, d: 225, h: 159 },
  { w: 100, d: 115, h: 215 },
  { w: 120, d: 184, h: 250 },
]) {
  for (const locked of [[], ["00488821"], ["10483880"]]) {
    const solve = (prune: boolean) => {
      let seed = 21;
      const options = {
        market: "cn" as const,
        intent: "lounge" as const,
        budget: 3,
        random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
        locked,
        accept: prune
          ? roomConstraints(room)
          : (p: StudioPlan) => !!arrange(room, p),
      };
      return [
        studioPlans(fixtures, options),
        studioMinimum(fixtures, "cn", "lounge", options),
      ];
    };
    assert.deepEqual(solve(true), solve(false));
  }
}
