import { strict as assert } from "assert";
import { readFileSync } from "fs";
import {
  axes,
  clearance,
  fits,
  productHref,
  readSpace,
  spaceQuery,
} from "../src/fit";
import dimensions from "../data/dimensions.json";
import { outerSize } from "../scripts/furnitureCatalog";
import type { Product } from "../src/world";

const limits = { w: 40, d: 28, h: 45 };
assert.deepEqual(readSpace({ w: "４０", d: "28", h: "45" }), limits);
assert.deepEqual(readSpace({ h: "34,5", w: "" }), { h: 34.5 });
assert.deepEqual(readSpace({ d: ".5" }), { d: 0.5 });
assert.equal(readSpace({}), undefined);
for (const d of ["0", "-1", "2e5", "20cm", "1.23", "10000", ["20"], 1, null]) {
  assert.equal(readSpace({ w: "40", d }), undefined);
}
assert.deepEqual(readSpace(spaceQuery(limits)), limits);
assert.equal(
  productHref("00576318", "gb", { w: 40 }),
  "/product/00576318?market=gb"
);
assert.equal(productHref("00576318"), "/product/00576318");
assert(fits(undefined));
assert(!fits(undefined, limits));
assert(fits(limits, limits));
assert(fits(limits, { d: 28 }));
assert(!fits(limits, { d: 27.9 }));
assert(!fits(limits, { h: 44.9 }));
assert(!fits(limits, { w: 28, d: 40 }));
assert.equal(clearance(23, 23.3), -0.3);
assert.equal(clearance(40, 36.7), 3.3);
assert.equal(clearance(28, 28), 0);

const measured: Record<string, number[]> = dimensions;
for (const [id, values] of Object.entries(measured)) {
  assert(/^s?\d{8}$/.test(id), id);
  assert.equal(values.length, 3);
  assert(
    values.every((v) => v > 0 && Number.isInteger(v * 10)),
    id
  );
}
// Same series, different articles. Avoid nominal/rounded dimensions and package order.
assert.deepEqual(measured["80576319"], [37, 28, 45]);
assert.deepEqual(measured["20569977"], [42, 33.5, 52]);
assert.deepEqual(measured["20307867"], [36.7, 23.3, 100.6]);
assert.deepEqual(measured["20469421"], [14, 24, 14]);
assert.deepEqual(measured["30619934"], [96.5, 207, 135]);
assert.deepEqual(measured["20593454"], [15.3, 19.7, 10.2]);

const products: Product[] = JSON.parse(
  readFileSync("public/market-index.json", "utf8")
);
type Row = { id: string; outer?: number[] };
const { furniture }: { furniture: Record<string, { items: Row[] }> } =
  JSON.parse(readFileSync("data/.feed/display.json", "utf8"));
const localSizes = new Map<string, Record<string, Row>>();
for (const [market, { items }] of Object.entries(furniture || {})) {
  for (const item of items) {
    if (!item.outer) continue;
    assert.equal(item.outer.length, 3);
    assert(
      item.outer.every((value) => value > 0 && Number.isInteger(value * 10))
    );
    if (!localSizes.has(item.id)) localSizes.set(item.id, {});
    localSizes.get(item.id)![market] = item;
  }
}
for (const { id, size } of products) {
  const expected = measured[id] || outerSize(localSizes.get(id) || {});
  assert.deepEqual(size && axes.map((axis) => size[axis]), expected, id);
}
