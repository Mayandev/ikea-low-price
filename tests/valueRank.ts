import { strict as assert } from "assert";
import { buildValueRanks } from "../src/valueRank";
import { unitPrice } from "../src/unitPrice";
import type { Alternative, Offer } from "../src/world";

function item(
  id: string,
  description: string,
  price: number,
  options: Partial<Offer> = {}
): Alternative {
  return {
    product: {
      id,
      name: "SAMPLE",
      label: "收纳",
      category: "收纳",
      image: "",
      type: "",
      deType: "",
      offers: [{ key: "cn", unit: "", price, cny: price, ...options }],
    },
    description,
  };
}

// The best litre price can cost more at checkout. Equal rates and duplicate
// rows must not inflate savings or let the most expensive pack set the gap.
const boxes = [
  item("a", "盒子，20x25x10 厘米/5 公升", 10),
  item("b", "盒子，10000 ml", 20),
  item("c", "盒子，0.5 公升", 3, { unit: "2 件装" }),
  item("d", "盒子，1 公升", 100),
  item("e", "盒子，1 公升", 0.05, { key: "us" }),
  item("f", "盒子，1 公升", 0.05, { member: true }),
  item("g", "盒子，1 公升", 0.05, { expires: "2030-01-01" }),
  item("h", "盒子，1 公升", Number.NaN),
  item("i", "盒子，1 公升", 0),
  item("j", "盒子，1 oz", 0.1),
  item("k", "带盖罐，1 公升", 0.1),
  item("l", "盒子，1 公升", 1, { unit: "pack" }),
];
boxes[0].product.offers.unshift({ key: "us", price: 1, cny: 8, unit: "" });
const ranked = buildValueRanks([...boxes, boxes[0]], "cn");
assert.deepEqual(ranked, [
  {
    entry: boxes[0],
    other: boxes[2],
    basis: "L",
    price: 2,
    otherPrice: 3,
    savings: 33,
    count: 4,
  },
]);
assert.deepEqual(buildValueRanks([...boxes].reverse(), "cn"), ranked);
assert.deepEqual(buildValueRanks(boxes.slice(0, 2), "cn"), []);
assert.deepEqual(buildValueRanks(boxes, "de"), []);
assert.equal(
  unitPrice("密封袋，1/0.4 公升", { price: 15, unit: "60 个装" }),
  undefined
);

// A same-type sticker comparison needs a local, vetted pair and matching
// packs. Measured rates come first even if their percentage gap is smaller.
const hanger = item("h1", "衣架，黑色", 10, { unit: "10 个" });
const fewer = item("h2", "衣架，白色", 8, { unit: "4 个" });
const low = item("p1", "挂钟，白色", 10);
const high = item("p2", "挂钟，黑色", 50, { alternatives: ["p1"] });
const pair = buildValueRanks([high, low, hanger, fewer], "cn");
assert.deepEqual(
  pair.map((r) => [r.entry.product.id, r.basis, r.price, r.savings]),
  [
    ["h1", "piece", 1, 50],
    ["p1", "pack", 10, 80],
  ]
);
assert.deepEqual(
  buildValueRanks([low, item("p3", "挂钟，绿色", 20)], "cn"),
  []
);
assert.deepEqual(
  buildValueRanks(
    [
      low,
      item("p4", "挂钟，红色", 30, {
        unit: "2 件装",
        alternatives: ["p1"],
      }),
    ],
    "cn"
  ),
  []
);
assert.deepEqual(
  buildValueRanks(
    [
      low,
      item("p5", "台钟，绿色", 30, {
        alternatives: ["p1"],
      }),
    ],
    "cn"
  ),
  []
);
