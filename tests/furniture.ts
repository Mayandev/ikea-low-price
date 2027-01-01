import { strict as assert } from "assert";
import { readFileSync } from "fs";
import { canPreview } from "../src/ar";
import { budgetValue } from "../src/planning";
import {
  arrangeCatalog,
  browseFurniture,
  catalogQuery,
  furnitureKind,
  furnitureKinds,
  initialFilters,
  readCatalog,
  rooms,
  roomTypes,
  roomStartingPrice,
  signals,
  hasSignal,
} from "../src/furniture";
import {
  current,
  formatId,
  marketKeys,
  Product,
  offerDate,
  Meta,
} from "../src/world";

const products: Product[] = JSON.parse(
  readFileSync("public/market-index.json", "utf8")
);
const meta: Meta = JSON.parse(readFileSync("data/index-meta.json", "utf8"));
assert.equal(formatId("s09017826"), "090.178.26");
assert.equal(formatId("00488821"), "004.888.21");
assert.equal(budgetValue("１９９，９９", "de"), 199.99);
assert.equal(budgetValue("1.299,95", "de"), 1299.95);
assert.equal(budgetValue("3999.95", "de"), 3999.95);
assert.equal(budgetValue("1,299.95", "us"), 1299.95);
assert.equal(budgetValue("３，９９９", "cn"), 3999);
assert.equal(budgetValue("３９，９９０", "jp"), 39990);
assert.equal(budgetValue("39,990.00", "jp"), undefined);
assert.equal(budgetValue("39,99", "jp"), undefined);
assert.equal(budgetValue("1.2.999", "de"), undefined);
assert.equal(budgetValue("1,00,999", "gb"), undefined);
assert.equal(budgetValue("1,234,567,890", "au"), undefined);
assert.equal(budgetValue("199.95", "jp"), undefined);
for (const bad of [
  "",
  "-12",
  "Infinity",
  "0",
  "1e3",
  "12.003",
  "001.234,00",
  "1,2,3",
  "nan",
])
  assert.equal(budgetValue(bad, "cn"), undefined);
assert.equal(
  readCatalog(
    { room: "living", kind: "sofa", max: "17", preview: "3d" },
    "us",
    "work"
  ).kind,
  undefined
);
assert.equal(
  readCatalog({ kind: "desk", preview: "3d" }, "us", "work").kind,
  "desk"
);
assert.equal(
  readCatalog(
    { room: ["living", "dining"], kind: "__proto__", limit: "999999999" },
    "gb"
  ).room,
  "all"
);
assert.equal(
  readCatalog({ limit: "999999999" }, "gb").limit,
  initialFilters.limit
);
assert.deepEqual(
  catalogQuery({
    ...initialFilters,
    room: "dining",
    kind: "table",
    q: "custom",
    max: 345,
    space: { w: 110, h: 96 },
  }),
  { kind: "table" }
);
for (const kind of ["tablelight", "plant", "rug", "curtain", "art"] as const) {
  assert(roomTypes("decor").includes(kind));
  assert.equal(readCatalog({ kind }, "jp", "decor").kind, kind);
}
for (const market of marketKeys) {
  const local = arrangeCatalog(products, market);
  const regular = products.filter((p) =>
    p.offers.some((o) => o.key === market && o.family)
  );
  const shelf = meta.furniture?.[market];
  assert.equal(regular.length, shelf?.count || 0);
  const byId = new Set(local.map((p) => p.id));
  assert.equal(byId.size, local.length);
  assert(local.every((p) => p.offers.some((o) => o.key === market)));
  for (const p of regular) {
    assert(byId.has(p.id), market + " omitted " + p.id);
    assert.equal(furnitureKind(p, market), current(p, market).family);
    assert.equal(offerDate(current(p, market), meta), shelf!.date);
    if (p.id.startsWith("s")) {
      const printed = formatId(p.id);
      assert.equal(printed.replace(/\./g, ""), p.id.slice(1));
      const found = browseFurniture(local, market, {
        ...initialFilters,
        q: printed,
      });
      assert(found.groups.flat().includes(p));
    }
  }
  if (!shelf) continue;
  const all = browseFurniture(local, market, initialFilters);
  assert.equal(all.groups.flat().length, local.length);
  assert.equal(all.count, local.length);
  assert(
    local.every((p) => furnitureKinds.includes(furnitureKind(p, market)!))
  );
  const seen = new Set<string>();
  for (const room of rooms) {
    const { groups, count } = browseFurniture(local, market, {
      ...initialFilters,
      room,
    });
    assert(count && groups.length, market + " empty room " + room);
    for (const product of groups.flat()) {
      seen.add(product.id);
      assert(roomTypes(room).includes(furnitureKind(product, market)!));
    }
    const example = roomStartingPrice(local, market, room);
    if (example) {
      assert.equal(example.offer.key, market);
      assert(!example.offer.expires && !example.offer.member);
      assert(groups.flat().includes(example.product));
      assert.notEqual(example.product.name, "SNIGLAR");
      if (room === "bedroom") assert.equal(example.kind, "bed");
    }
    if (room === "dining")
      assert(
        !groups
          .flat()
          .some((p) => ["SNIGLAR", "FEJAN", "TÄRNÖ"].includes(p.name))
      );
  }
  assert.deepEqual(seen, byId);
  for (const signal of signals) {
    const { groups } = browseFurniture(local, market, {
      ...initialFilters,
      signal,
    });
    assert.deepEqual(
      new Set(groups.flat()),
      new Set(local.filter((p) => hasSignal(p, market, signal)))
    );
    if (signal === "low")
      assert(groups.flat().every((p) => !current(p, market).family));
  }
  const measured = regular.find((p) => p.size && !canPreview(p));
  if (measured) {
    const matching = {
      ...initialFilters,
      q: measured.id,
      space: measured.size,
    };
    assert.equal(browseFurniture(local, market, matching).count, 1);
    assert.equal(
      browseFurniture(local, market, { ...matching, preview: true }).count,
      0
    );
  }
  const sample = regular.find(canPreview)!;
  assert(sample, market + " missing regular 3D item");
  const exact = {
    ...initialFilters,
    q: sample.id,
    preview: true,
    max: current(sample, market).price,
    space: sample.size,
  };
  assert.deepEqual(browseFurniture(local, market, exact).groups, [[sample]]);
  assert.equal(
    browseFurniture(local, market, { ...exact, max: exact.max - 0.01 }).count,
    0
  );
  assert.equal(
    browseFurniture(local, market, {
      ...exact,
      space: { w: sample.size.w - 0.1 },
    }).count,
    0
  );
  for (const q of [
    "书桌",
    "办公椅",
    "餐桌",
    "餐椅",
    "床架",
    "衣柜",
    "沙发",
    "coffee table",
    "ダイニングチェア",
    "Schreibtisch",
  ]) {
    assert(
      browseFurniture(local, market, { ...initialFilters, q }).count,
      market + " no " + q
    );
  }
  for (const sort of ["ascending", "descending"] as const) {
    const { groups } = browseFurniture(local, market, {
      ...initialFilters,
      sort,
      preview: true,
    });
    const amounts = groups.map(([p]) => current(p, market).price);
    assert(groups.flat().every(canPreview));
    assert.deepEqual(
      amounts,
      [...amounts].sort((a, b) => (sort === "ascending" ? a - b : b - a))
    );
  }
}
console.log(
  "Checked furniture coverage, local prices, filters and private budget fields across all markets"
);
