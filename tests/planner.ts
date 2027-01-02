import "./fit";
import "./furniture";
import "./ar";
import "./measure";
import "./roomTilt";
import "./shareTargets";
import "./studioPlans";
import "./studioDecor";
import "./studioRoom";
import "./studioVision";
import "./scanRoom";
import "./catalogSearch";
import "./series";
import "./nearBudget";
import "./valueRank";
import "./rankings";
import "./history";
import "./watch";
import { directoryGroups, directoryProduct } from "../src/directory";
import { unitPrice, compareUnitPrices } from "../src/unitPrice";
import { strict as assert } from "assert";
import { readFileSync } from "fs";
import ideas from "../data/ideas.json";
import extra from "../data/idea-swaps.json";
import {
  cents,
  decode,
  encode,
  priceIn,
  Slot,
  suggestions,
} from "../src/planning";
import { quantity, quote } from "../src/shopping";
import { readMax } from "../src/budget";
import type { Product, Market } from "../src/world";

const products: Product[] = JSON.parse(
  readFileSync("public/market-index.json", "utf8")
);
const byId = new Map(products.map((p) => [p.id, p]));
const swaps: Record<string, string[]> = extra;
const single = (id: string, price: number): Product => ({
  ...products[0],
  id,
  offers: [{ key: "cn", price, cny: price, unit: "" }],
});
const a = single("00000001", 0.1);
const b = single("00000002", 0.2);
const c = single("00000003", 0.4);
const example: Slot[] = [
  { base: a.id, options: [a] },
  { base: c.id, options: [c, b] },
];
const chosen = decode(example, a.id + "," + c.id)!;
assert.equal(suggestions(example, chosen, "cn", 0.3).best!.cents, 30);
assert.equal(suggestions(example, chosen, "cn", 0.29).best!.count, 1);
assert.equal(suggestions(example, chosen, "cn", 0.09).best, undefined);
assert.equal(suggestions(example, chosen, "cn", 0.29).next, undefined);
assert.equal(suggestions(example, chosen, "cn", 0.3).next!.picks[1].product, b);
assert.equal(decode(example, "00000002,00000003"), undefined);
assert.equal(decode(example, "00000001,00000001"), undefined);
assert.equal(decode(example, ["00000001", "00000003"]), undefined);
assert.throws(() => priceIn(a, "us"), /Missing local price/);
assert.equal(quote([a, b], "cn").total, 0.3);
assert.equal(quote([a, b], "us").total, 0);
assert.equal(quote([a, b], "cn", { [a.id]: 99, [b.id]: 2 }).total, 10.3);
for (const n of [-1, 0, 1.25, 100, Number.NaN, undefined])
  assert.equal(quantity(n), 1);
assert.equal(readMax("500.1", "jp"), 0);
assert.equal(readMax("1.234", "gb"), 0);
assert.equal(readMax("30", "cn"), 30);

const small = unitPrice("附盖罐，透明玻璃，0.5 公升", {
  price: 9.99,
  unit: "",
});
const large = unitPrice("附盖罐，透明玻璃，1 公升", { price: 12.99, unit: "" });
assert.equal(small?.price, 19.98);
assert.equal(large?.price, 12.99);
assert.equal(
  unitPrice("Food container with lid, blue, 70 ml", {
    price: 2.1,
    unit: "3 件装",
  })?.price.toFixed(2),
  "10.00"
);
assert.equal(
  unitPrice("Teppich flach gewebt, natur, 50x80 cm", { price: 2, unit: "" })
    ?.price,
  5
);
assert.equal(
  unitPrice("Rug, white, 1 ' 6 \"x2 ' 0 \"", { price: 9, unit: "" })?.price,
  3
);
assert.equal(
  unitPrice("Storage box, 50x80 cm", { price: 2, unit: "" }),
  undefined
);
assert.equal(
  unitPrice("Storage box, 80x40x20 cm", { price: 2, unit: "" }),
  undefined
);
assert.equal(
  unitPrice("收纳盒，1 公升", { price: 2, unit: "pack" }),
  undefined
);
assert.equal(compareUnitPrices(small, { unit: "ft²", price: 3 }), undefined);

let checked = 0;
for (const regions of Object.values(ideas)) {
  for (const [key, plan] of Object.entries(regions)) {
    const market = key as Market;
    const local = (id: string) =>
      byId.get(id)?.offers.some((o) => o.key === market);
    const slots = plan.ids.filter(local).map((base) => ({
      base,
      options: [base, ...(swaps[base] || []).filter(local)].map(
        (id) => byId.get(id)!
      ),
    }));
    const ids = slots.flatMap((s) => s.options.map((p) => p.id));
    assert.equal(
      new Set(ids).size,
      ids.length,
      market + " duplicate idea article"
    );
    assert(slots.length > 0);
    for (let mask = 0; mask < 2 ** slots.length; mask++) {
      const picks = slots.map((s, i) => ({
        product: s.options[0],
        included: !!(mask & (1 << i)),
      }));
      assert.deepEqual(decode(slots, encode(picks)), picks);
      const selected = slots.filter((_, i) => picks[i].included);
      // Independent oracle: sort the lowest price per purpose, then fill up to the cap.
      const totals = selected
        .map((s) => Math.min(...s.options.map((p) => priceIn(p, market))))
        .sort((x, y) => x - y);
      const cost = totals.reduce((x, y) => x + y, 0);
      for (const limit of [
        0,
        1,
        plan.budget,
        Math.max(0, cost - 1) / 100,
        cost / 100,
        999999,
      ]) {
        const { best, next } = suggestions(slots, picks, market, limit);
        let expected = 0,
          count = 0;
        for (const price of totals) {
          if (expected + price > cents(limit)) break;
          expected += price;
          count++;
        }
        assert.equal(best?.count || 0, count);
        assert.equal(best?.cents || 0, expected);
        if (next) {
          assert.notEqual(encode(next.picks), encode(picks));
          assert.deepEqual(
            next.picks.map((p) => p.included),
            picks.map((p) => p.included)
          );
        }
        for (const result of [best, next]) {
          if (!result) continue;
          assert(result.cents <= cents(limit));
          const items = result.picks
            .filter((p) => p.included)
            .map((p) => p.product);
          assert.equal(cents(quote(items, market).total), result.cents);
          result.picks.forEach((p, i) => {
            if (!picks[i].included) assert.deepEqual(p, picks[i]);
          });
          assert.deepEqual(decode(slots, encode(result.picks)), result.picks);
        }
        checked++;
      }
    }
  }
}
console.log(
  "Verified",
  checked,
  "planner selections and limits, sharing, pack totals and currency boundaries"
);

// Partition every catalogue by market before grouping. A common family name
// must not combine subcategories, or lose a variant from the local index.
const directoryMarkets: Market[] = ["cn", "jp", "au", "us", "de", "gb"];
for (const category of new Set(products.map((p) => p.category))) {
  const items = products.filter((p) => p.category === category);
  const groups = Array.from(new Set(items.map((p) => p.label)), (label) => ({
    label,
    items: items
      .filter((p) => p.label === label)
      .map((p) => ({
        ...p,
        offers: p.offers.map((o) => ({ ...o, description: p.name })),
      })),
  }));
  const regionalSeed = groups.map((g) => ({
    label: g.label,
    items: g.items.map((p) => directoryProduct(p, "cn")),
  }));
  for (const key of [...directoryMarkets, "all"] as const) {
    const result = directoryGroups(groups, key);
    const catalog = items.filter(
      (p) => key === "all" || p.offers.some((o) => o.key === key)
    );
    const hydrated = directoryGroups(regionalSeed, key, catalog);
    assert.deepEqual(hydrated.other, result.other);
    const ids = (view: ReturnType<typeof directoryGroups>) =>
      view.sections.map((s) =>
        s.rows.map((r) => r.map((p) => [p.id, p.offer.price, p.offer.key]))
      );
    assert.deepEqual(ids(hydrated), ids(result));
    if (key === "cn")
      assert.deepEqual(ids(directoryGroups(regionalSeed, key)), ids(result));
    const expected = items.filter(
      (p) => key === "all" || p.offers.some((o) => o.key === key)
    );
    assert.equal(
      result.series,
      new Set(expected.map((p) => JSON.stringify([p.label, p.name]))).size
    );
    const shown = result.sections.flatMap((section) => section.rows.flat());
    assert.equal(result.count, expected.length);
    assert.deepEqual(
      shown.map((p) => p.id).sort(),
      expected.map((p) => p.id).sort()
    );
    assert.deepEqual(
      result.other.flatMap((row) => row.ids).sort(),
      items
        .filter((p) => !expected.includes(p))
        .map((p) => p.id)
        .sort()
    );
    for (const section of result.sections) {
      for (const variations of section.rows) {
        for (const p of variations) {
          assert.equal(p.name, variations[0].name);
          if (key !== "all") assert.equal(p.offer.key, key);
          const field = key === "all" ? "cny" : "price";
          assert(p.offer[field] >= variations[0].offer[field]);
        }
      }
    }
  }
}
console.log(
  "Checked article links, grouping and starting prices for all categories and markets"
);
