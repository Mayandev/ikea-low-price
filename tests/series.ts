import { strict as assert } from "assert";
import { groupSeries } from "../src/series";
import type { Product, Offer } from "../src/world";

function item(
  id: string,
  cnDescription = "盒子，白色",
  changes: Partial<Offer> = {}
): Product {
  return {
    id,
    cnDescription,
    name: "SAMPLE",
    category: "收纳",
    label: "收纳盒",
    type: "Box",
    deType: "Box",
    image: "",
    offers: [
      { key: "us", price: 1, cny: 7, unit: "" },
      { key: "cn", price: 20, cny: 20, unit: "", ...changes },
    ],
  };
}

const white = item("a");
const red = item("b", "盒子, 红色，15x15 厘米", { price: 15 });
const lid = item("c", "附盖储物盒，白色");
const pack = item("d", "盒子，白色", { unit: "2 件装" });
const member = item("e", "盒子，蓝色", { member: true });
const promo = item("f", "盒子，白色", { expires: "2030-01-01" });
const foreign = item("g", "盒子，蓝色", { key: "de" });
const items = [white, lid, red, pack, member, promo, foreign];

// No cross-market offers, re-sorting or merging different product types.
assert.deepEqual(groupSeries(items, "cn"), [
  [white, red],
  [lid],
  [pack],
  [member],
  [promo],
]);
assert.deepEqual(groupSeries([red, white], "cn"), [[red, white]]);
assert.deepEqual(groupSeries(items, "gb"), []);
assert.deepEqual(groupSeries([white, pack, promo], "us"), [
  [white, pack, promo],
]);
const separate = [
  white,
  { ...red, type: "Box with lid" },
  { ...red, id: "h", name: "OTHER" },
  { ...red, id: "i", category: "其他" },
  { ...red, id: "j", label: "鞋盒" },
  { ...red, id: "k", type: "" },
  { ...red, id: "l", type: "" },
];
assert.equal(groupSeries(separate, "us").length, separate.length);
const german = { ...foreign, id: "m", deType: "Box mit Deckel" };
assert.equal(groupSeries([german, foreign], "de").length, 2);

// The same article can have a different translated type in the local feed.
const local = item("n", "盒子，白色", {
  key: "gb",
  description: "Box with lid, white",
});
const plain = item("o", "盒子，白色", { key: "gb", description: "Box, white" });
const otherLid = item("p", "盒子，蓝色", {
  key: "gb",
  description: "Box with lid, blue",
});
assert.deepEqual(groupSeries([local, plain, otherLid], "gb"), [
  [local, otherLid],
  [plain],
]);
