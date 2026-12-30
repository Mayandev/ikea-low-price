// Run with node scripts/arFrames.test.js. No USD SDK in production.
const assert = require("assert").strict;
const { readFileSync } = require("fs");
const { join } = require("path");
const dimensions = require("../data/dimensions.json");
const models = require("../data/ar-models.json");

function checkGlb(bytes, [w, d, h]) {
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, end));
  // Positions are baked in metres, without node transforms. Validate actual
  // geometry, including floor contact, rather than trusting accessor metadata.
  const positions = [[], [], []];
  for (const part of doc.meshes[0].primitives) {
    const accessor = doc.accessors[part.attributes.POSITION];
    const view = doc.bufferViews[accessor.bufferView];
    assert.equal(accessor.componentType, 5126);
    assert.equal(accessor.type, "VEC3");
    const start = end + 8 + view.byteOffset;
    for (let i = 0; i < accessor.count * 3; i++)
      positions[i % 3].push(bytes.readFloatLE(start + i * 4));
  }
  const mm = (n) => Math.round(1000 * n);
  const edges = positions.map((values) => [
    Math.min(...values),
    Math.max(...values),
  ]);
  assert.deepEqual(
    edges.map(([a, b]) => mm(b - a)),
    [w, h, d]
  );
  assert.equal(edges[1][0], 0);
}

function checkUsdz(bytes, frame = false) {
  // USDZ starts with an uncompressed USDC. Model packages may also contain
  // textures, while generated outlines contain just the root layer.
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt16LE(8), 0);
  const offset = 30 + bytes.readUInt16LE(26) + bytes.readUInt16LE(28);
  assert.equal(offset % 64, 0);
  assert.equal(bytes.toString("ascii", offset, offset + 8), "PXR-USDC");
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  const count = bytes.readUInt16LE(bytes.length - 12);
  if (frame) assert.equal(count, 1);
  else assert(count >= 1);
  let entry = bytes.readUInt32LE(bytes.length - 6);
  for (let i = 0; i < count; i++) {
    assert.equal(bytes.readUInt32LE(entry), 0x02014b50);
    const local = bytes.readUInt32LE(entry + 42);
    assert.equal(bytes.readUInt32LE(local), 0x04034b50);
    assert.equal(bytes.readUInt16LE(local + 8), 0);
    const data =
      local +
      30 +
      bytes.readUInt16LE(local + 26) +
      bytes.readUInt16LE(local + 28);
    assert.equal(data % 64, 0);
    entry +=
      46 +
      bytes.readUInt16LE(entry + 28) +
      bytes.readUInt16LE(entry + 30) +
      bytes.readUInt16LE(entry + 32);
  }
  assert.equal(entry, bytes.length - 22);
}

function checkFrames() {
  const seen = new Set();
  for (const [id, cm] of Object.entries(dimensions)) {
    if (models[id]) continue;
    const size = cm.map((value) => Math.round(value * 10));
    const name = size.join("-");
    if (seen.has(name)) continue;
    const base = join(__dirname, "../public/ar/frames", name);
    checkGlb(readFileSync(base + ".glb"), size);
    checkUsdz(readFileSync(base + ".usdz"), true);
    seen.add(name);
  }
  console.log(
    "Verified AR frame dimensions and packaging for",
    seen.size,
    "sizes"
  );
}
checkFrames();
const packages = new Set(Object.values(models));
for (const model of packages) {
  checkUsdz(
    readFileSync(join(__dirname, "../public/ar/models", model + ".usdz"))
  );
}
console.log("Verified USDZ packaging for", packages.size, "furniture models");
