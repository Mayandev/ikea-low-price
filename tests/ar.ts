import { cardRow, readCard, arShelf } from "../src/arShelf";
import { marketKeys, Product } from "../src/world";
import { strict as assert } from "assert";
import { existsSync, readFileSync, readdirSync } from "fs";
import dimensions from "../data/dimensions.json";
import catalogModels from "../data/ar-models.json";
import lightModels from "../data/ar-light-models.json";
import { glbSource, invalidateScene } from "../src/components/world/arModel";
import {
  arPath,
  arVariant,
  asset,
  canPreview,
  furnitureType,
  placementNote,
  layout,
  Measured,
  parseScene,
  resolveScene,
} from "../src/ar";

function item(id: keyof typeof dimensions) {
  const [w, d, h] = dimensions[id];
  return { id, size: { w, d, h }, offers: [{ key: "cn" }] } as Measured;
}

// Match the article number even where a different colour or width shares
// the same series name. A 171 cm three-seater cannot stand in for a 178 cm one.
const blue = item("00488821");
assert.equal(asset(blue), "/ar/models/00488821");
assert.deepEqual(blue.size, { w: 121, d: 78, h: 68 });
assert.notEqual(asset(blue), asset(item("10489009")));
assert.equal(asset(item("10489009")), asset(item("90489010")));
assert.equal(item("40595937").size.w, 171);
assert.equal(item("40573285").size.w, 178);
assert.notEqual(asset(item("40595937")), asset(item("40573285")));
assert.equal(item("30620126").size.w, 132); // includes ladder
assert.deepEqual(item("50522667").size, { w: 67, d: 67, h: 123 });
assert.equal(
  placementNote({ ...blue, name: "GLOSTAD", label: "沙发" }),
  "arBackrest"
);
assert.equal(placementNote(item("20573173")), "arWallUnit");
assert.equal(
  placementNote({ ...item("00361493"), name: "HAMMARN" }),
  "arHammarn"
);
for (const label of ["落地灯", "工作灯", "台灯"])
  assert.equal(furnitureType({ label }), "lighting");
assert.equal(furnitureType({ label: "沙发床" }), "sofas");
assert.equal(furnitureType({ label: "床头柜" }), "storage");
assert.equal(furnitureType({ label: "茶几" }), "tables");
assert.equal(furnitureType({ label: "床与床架" }), "beds");
assert.equal(furnitureType({ label: "办公椅" }), "seating");
assert.equal(furnitureType({ label: "餐椅配件" }), undefined);
assert.equal(furnitureType({ label: "收纳脚凳" }), "seating");
assert.equal(furnitureType({ label: "踏脚凳" }), "seating");
assert.equal(furnitureType({ label: "衣架" }), "organizers");
assert.equal(placementNote(item("80605430")), "arSandsberg");
assert.equal(placementNote(item("90255308")), "arFejan");
assert.equal(placementNote(item("40341568")), "arMirror");
assert.notEqual(asset(item("60246198")), asset(item("00162380")));
assert.equal(asset(item("80179433")), asset(item("60179434")));
assert.notEqual(asset(item("40561843")), asset(item("60179434")));

const variant = {
  ...blue,
  cnDescription: "双人沙发，基尼萨 中蓝，121x78 厘米",
};
assert.equal(arVariant(variant, "cn", "zh-CN"), "双人沙发，基尼萨 中蓝");
assert.equal(arVariant(variant, "gb", "zh-CN"), undefined);
assert.equal(arVariant(variant, "cn", "en"), undefined);
const table = item("80576319");
assert.deepEqual(layout([blue, table], 5).size, { w: 163, d: 78, h: 68 });
const shelf = item("20307867");
const pair = [table, shelf];
assert.equal(asset(table), asset(item("00576318")));
assert.notEqual(asset(table), asset(item("20569977")));
assert.equal(asset(item("20593454")), "/ar/models/20593454");
assert.equal(canPreview(item("20593454")), true);
assert.equal(asset(item("20434832")), asset(item("20469421")));
assert.notEqual(asset(item("60180885")), asset(item("19440848"))); // lid
assert.notEqual(asset(item("70590764")), asset(item("40590765"))); // finish
assert.equal(placementNote(item("60480544")), "arBasketHandle");
assert.equal(placementNote(item("80217798")), "arFoldingChair");
assert.equal(placementNote(item("30303736")), "arRail");
assert.equal(furnitureType({ label: "收纳盒" }), "organizers");
assert.equal(furnitureType({ name: "JONAXEL", label: "收纳用品" }), "storage");
// Fit checks still work for a new measured item that has no model yet.
// It must not enter the viewer, even through an old shared scene.
const unmodeled = { ...table, id: "00000000" };
assert.equal(canPreview(unmodeled), false);
assert.throws(() => asset(unmodeled), /Unavailable AR model/);
assert.throws(() => resolveScene([unmodeled.id], [unmodeled], "cn"));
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
const assets: Record<string, string> = catalogModels;
for (const [id, model] of Object.entries(assets)) {
  assert(id in dimensions, id);
  assert.equal(assets[model], model, id);
}
for (const id of lightModels) assert.equal(assets[id], id);
assert.equal(new Set(lightModels).size, lightModels.length);
const unused = new Set(models.map((file) => "/ar/models/" + file));
for (const [id, cm] of Object.entries(dimensions)) {
  const product = item(id as keyof typeof dimensions);
  if (!canPreview(product)) continue;
  const path = asset(product);
  const glb = path + ".glb";
  assert(existsSync("public" + path + ".usdz"), path);
  assert(path.startsWith("/ar/models/"), id);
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

// A compact page must still launch the correct model, offer and installation
// notice. Checking all markets guards against mixed-market article numbers.
for (const market of marketKeys) {
  const local: Product[] = JSON.parse(
    readFileSync("public/browse/" + market + ".json", "utf8")
  );
  const measured = local.filter(canPreview);
  const { summary, visible } = arShelf(local, market);
  assert.equal(summary.total, measured.length);
  assert.equal(visible.length, Math.min(12, measured.length));
  for (const p of measured) {
    const card = readCard(
      JSON.parse(JSON.stringify(cardRow(p, market, "zh-CN"))),
      market
    );
    assert.equal(asset(card), asset(p));
    assert.equal(card.image, p.image);
    assert.deepEqual(card.size, p.size);
    assert.equal(placementNote(card), placementNote(p), p.id);
    assert.equal(
      arVariant(card, market, "zh-CN"),
      arVariant(p, market, "zh-CN")
    );
    assert.equal(card.offers.length, 1);
    for (const key of [
      "price",
      "key",
      "unit",
      "expires",
      "lower",
      "lowPrice",
      "member",
      "family",
    ] as const)
      assert.equal(card.offers[0][key], p.offers[0][key], p.id + " " + key);
  }
}
