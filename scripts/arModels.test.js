// Run with node scripts/arModels.test.js. No USD SDK in production.
const assert = require("assert").strict;
const { readFileSync } = require("fs");
const { join } = require("path");
const models = require("../data/ar-models.json");

function checkUsdz(bytes) {
  // USDZ starts with an uncompressed USDC and can include textures.
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt16LE(8), 0);
  const offset = 30 + bytes.readUInt16LE(26) + bytes.readUInt16LE(28);
  assert.equal(offset % 64, 0);
  assert.equal(bytes.toString("ascii", offset, offset + 8), "PXR-USDC");
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  const count = bytes.readUInt16LE(bytes.length - 12);
  assert(count >= 1);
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

const packages = new Set(Object.values(models));
for (const model of packages) {
  checkUsdz(
    readFileSync(join(__dirname, "../public/ar/models", model + ".usdz"))
  );
}
console.log("Verified USDZ packaging for", packages.size, "furniture models");
