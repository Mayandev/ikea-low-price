import { strict as assert } from "assert";
import {
  activePicks,
  officialPicks,
  restorePicks,
  OfficialPick,
  score,
  Signal,
} from "../src/rankings";
import type { Market } from "../src/world";

function pick(
  id: string,
  price: number,
  signal: Signal,
  key: Market = "cn"
): OfficialPick {
  return {
    product: {
      id,
      name: "SAMPLE",
      label: "灯",
      category: "照明",
      image: "",
      type: "",
      deType: "",
      offers: [{ key, unit: "", price, cny: price }],
    },
    description: "",
    signal,
  };
}
const lamp = { rank: 2, category: "台灯热销榜" };
const china = [
  pick("a", 10, lamp),
  pick("b", 5, lamp),
  pick("c", 1, { ...lamp, rank: 3 }),
  pick("d", 12, { rank: 1, category: "落地灯热销榜" }),
  pick("e", 2, { rank: 1, category: "吊灯热销榜" }),
  pick("invalid", 2, { reviews: 999 }),
];
const us = [
  pick("f", 7, { reviews: 58 }, "us"),
  pick("g", 2, { reviews: 58 }, "us"),
  pick("h", 1, { reviews: 2 }, "us"),
];
const all = [...china, ...us];
const ids = (rows: OfficialPick[]) => rows.map((row) => row.product.id);
assert.deepEqual(ids(officialPicks(all, "cn")), ["d", "e", "b"]);
assert.deepEqual(ids(officialPicks(all, "us")), ["g"]);
assert.deepEqual(officialPicks(all, "jp"), []);
const activity = ["f", "removed", "a"].map((id) => ({
  id,
  views: 2,
  saves: 1,
  clicks: 3,
}));
assert.equal(score(activity[0]), 11);
assert.deepEqual(
  activePicks(
    all.map((row) => row.product),
    "cn",
    activity
  ).map((row) => row.product.id),
  ["a"]
);

// Loading more results must preserve rank order, text and local prices.
const usCatalog = us.map(({ product: p }) => ({
  ...p,
  offers: p.offers.map((o) => ({ ...o, description: "Desk lamp" })),
}));
const restored = restorePicks(usCatalog, "us", [
  { id: "h", signal: { reviews: 2 } },
  { id: "missing", signal: { reviews: 1 } },
  { id: "f", signal: { reviews: 58 }, cnName: "台灯" },
]);
assert.deepEqual(ids(restored), ["h", "f"]);
assert.equal(restored[0].description, "Desk lamp");
assert.equal(restored[1].product.cnName, "台灯");
assert.deepEqual(
  restorePicks(usCatalog, "cn", [{ id: "h", signal: lamp }]),
  []
);
