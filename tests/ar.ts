import { strict as assert } from "assert";
import { existsSync, readFileSync, readdirSync } from "fs";
import dimensions from "../data/dimensions.json";
import { glbSource, invalidateScene } from "../src/components/world/arModel";
import {
  arPath,
  asset,
  layout,
  Measured,
  parseScene,
  resolveScene,
} from "../src/ar";

function item(id: keyof typeof dimensions) {
  const [w, d, h] = dimensions[id];
  return { id, size: { w, d, h }, offers: [{ key: "cn" }] } as Measured;
}

const table = item("80576319");
const shelf = item("20307867");
const pair = [table, shelf];
assert.equal(asset(table), asset(item("00576318")));
assert.notEqual(asset(table), asset(item("20569977")));
assert.equal(asset(item("20593454")), "/ar/frames/153-197-102");
assert.deepEqual(layout([table], 20).size, table.size);
assert.deepEqual(layout(pair, 5).size, { w: 78.7, d: 28, h: 100.6 });
assert.deepEqual(
  layout([...pair, table], 5).parts.map((part) => part.offset),
  ["0m 0m 0m", "0.4185m 0m -0.0235m", "0.837m 0m 0m"]
);

assert.equal(arPath([table], "cn", 0), "/product/80576319?market=cn#ar");
assert.deepEqual(parseScene("#ar"), { ids: [], gap: 5 });
const link = arPath([table, item("00576318"), item("s59187576")], "gb", 0);
assert.deepEqual(parseScene(new URL(link, "https://example.org").hash), {
  ids: ["00576318", "s59187576"],
  gap: 0,
});
for (const hash of [
  "#ar=",
  "#ar=123:5",
  "#ar=80576319:6",
  "#ar=80576319:5&w=120",
  "#ar=80576319,80576319,80576319:5",
])
  assert.equal(parseScene(hash), undefined, hash);
assert.deepEqual(resolveScene([shelf.id, table.id], pair, "cn"), [
  shelf,
  table,
]);
assert.throws(() => resolveScene([table.id], pair, "gb"));
assert.throws(() => resolveScene(["00000000"], pair, "cn"));
assert.throws(() =>
  resolveScene([table.id], [{ ...table, size: undefined }], "cn")
);

// The dedicated models use a single untransformed mesh, with metre positions
// baked into each primitive. Check real vertices, not the declared bounds.
function modelSize(file: string) {
  const bytes = readFileSync(file);
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, end));
  assert.deepEqual(doc.nodes, [{ mesh: 0, name: doc.nodes[0].name }], file);
  const min = [Infinity, Infinity, Infinity],
    max = min.map(() => -Infinity);
  for (const part of doc.meshes[0].primitives) {
    const attr = doc.accessors[part.attributes.POSITION];
    const view = doc.bufferViews[attr.bufferView];
    assert.equal(attr.componentType, 5126);
    assert.equal(attr.type, "VEC3");
    const base = end + 8 + (view.byteOffset || 0) + (attr.byteOffset || 0);
    for (let i = 0; i < attr.count; i++) {
      for (let k = 0; k < 3; k++) {
        const n = bytes.readFloatLE(base + i * (view.byteStride || 12) + k * 4);
        min[k] = Math.min(min[k], n);
        max[k] = Math.max(max[k], n);
      }
    }
  }
  // The lineup assumes a floor-level origin centred on the footprint.
  assert(Math.abs(min[1]) < 0.0005, file);
  for (const k of [0, 2]) assert(Math.abs(max[k] + min[k]) < 0.001, file);
  return [0, 2, 1].map((k) => Math.round((max[k] - min[k]) * 1000));
}

const models = readdirSync("public/ar/models").filter((f) =>
  f.endsWith(".glb")
);
const unused = new Set(models.map((file) => "/ar/models/" + file));
for (const [id, cm] of Object.entries(dimensions)) {
  const path = asset(item(id as keyof typeof dimensions));
  const glb = path + ".glb";
  assert(existsSync("public" + path + ".usdz"), path);
  if (path.startsWith("/ar/frames/")) {
    assert(existsSync("public" + glb), glb);
    continue;
  }
  const mm = cm.map((n) => Math.round(n * 10));
  assert.deepEqual(modelSize("public" + glb), mm, id);
  unused.delete(glb);
}
assert.deepEqual([...unused], []);

// Duplicate placements should share a fresh request after a failed scene.
const path = asset(table);
assert.equal(glbSource(path), path + ".glb");
invalidateScene(layout([table, table], 5));
assert.equal(glbSource(path), path + ".glb?retry=1");
assert.equal(glbSource(asset(shelf)), asset(shelf) + ".glb");
