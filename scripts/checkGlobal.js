const assert = require("assert").strict;
const data = require("../data/.feed/display.json");
const products = require("../public/market-index.json");
const models = require("../data/ar-models.json");
const unique = new Map(products.map((p) => [p.id, p]));
const markets = require("../data/markets.json");
const meta = require("../data/index-meta.json");
const china = data.china;
const classifyChina = require("./chinaCategories");
assert.deepEqual(classifyChina("储物篮，白色"), {
  category: "收纳",
  label: "收纳篮",
});
const { outerSize, furniturePages } = require("./furnitureCatalog");
const imperial = { outer: [119.9, 59.7, 75.1] },
  metric = { outer: [120, 60, 75] };
assert.deepEqual(outerSize({ us: imperial, cn: metric }), metric.outer);
assert.deepEqual(outerSize({ us: imperial }), imperial.outer);
assert.equal(outerSize({ gb: imperial, de: metric }), undefined);
assert.equal(
  outerSize({ us: imperial, de: { outer: [120, 62, 75] } }),
  undefined
);
assert.equal(outerSize({ cn: {} }), undefined);
const row = { offers: [{ key: "cn", family: "desk" }] };
assert(!furniturePages([row, row]).some((route) => route.room !== "all"));
assert.deepEqual(
  furniturePages([row, row, row])
    .filter((route) => route.room !== "all")
    .map((route) => route.path),
  ["/furniture/cn/work"]
);
// A local search is the same ordered catalogue with only that market's
// public offer. Never copy private feed fields or another market's price.
for (const key of ["cn", ...Object.keys(markets)]) {
  const photos = new Map(
    (data.furniture[key]?.items || []).map((p) => [p.id, p.image])
  );
  const expected = products
    .filter((p) => p.offers.some((o) => o.key === key))
    .map(({ offers, cnName, cnDescription, ...p }) => ({
      ...p,
      ...(!p.image.startsWith("/") &&
        photos.has(p.id) && {
          image: photos.get(p.id).replace("?f=xxs", "?f=xs"),
        }),
      ...(key === "cn" && cnName && { cnName, cnDescription }),
      offers: offers.filter((o) => o.key === key),
    }));
  assert.deepEqual(
    require("../public/browse/" + key + ".json"),
    expected,
    key + " public catalog"
  );
  assert.deepEqual(
    require("../public/browse/ar-" + key + ".json"),
    expected.filter((p) => p.size && models[p.id]),
    key + " AR catalog"
  );
}
const originals = require("../data/cn-originals.json");
assert.equal(unique.size, products.length);
const palette = require("../data/studio-palette.json");
for (const p of products) {
  if (p.render) {
    assert.equal(p.render, models[p.id]);
    assert(palette[p.render]);
    assert(
      require("fs").existsSync("public/studio/pieces/" + p.render + ".webp")
    );
  }
}
assert.equal(new Set(originals).size, 156);
const guide = new Map(china.products.map((p) => [p.id, p]));
for (const id of originals) assert(guide.has(id), id);
for (const [id, link] of Object.entries(require("../data/cn-related.json"))) {
  assert(
    originals.includes(id) && id !== link.id && link.note && guide.has(link.id),
    id
  );
  assert.equal(
    guide.get(link.id).name.split(" ")[0],
    guide.get(id).name.split(" ")[0]
  );
}
let count = 0;
for (const [key, rows] of Object.entries({
  ...data.entries,
  cn: china.products,
})) {
  for (const r of [...rows, ...(data.furniture[key]?.items || [])]) {
    const p = unique.get(r.id);
    const offer = p?.offers.find((o) => o.key === key);
    if (key === "cn" && !r.family && !r.verified) {
      assert(!offer, r.id);
      continue;
    }
    count++;
    assert.equal(offer.price, r.price);
    assert.equal(
      offer.lowPrice,
      r.lowPrice,
      "Price badge differs for " + key + "/" + r.id
    );
    assert.equal(offer.unit, r.unit);
    if (key !== "cn") assert.equal(offer.description, r.description);
    const currency = key === "cn" ? "CNY" : markets[key].currency;
    assert(
      Math.abs(offer.cny - (r.price * meta.rates.CNY) / meta.rates[currency]) <
        0.00501
    );
    assert(p.offers.every((o, i) => !i || o.cny >= p.offers[i - 1].cny));
    if (r.family) {
      assert.equal(offer.checked, data.furniture[key].date);
      assert(!offer.member && !offer.expires);
      for (const flag of ["family", "fresh", "lower", "bestseller"])
        assert.equal(offer[flag], r[flag]);
    } else {
      assert(!offer.family && !offer.checked);
      if (key === "cn") assert.equal(!!offer.member, r.member);
    }
  }
}
assert.equal(
  count,
  products.reduce((sum, p) => sum + p.offers.length, 0)
);
console.log(
  "Verified",
  count,
  "public quotes across",
  products.length,
  "products"
);

// Every indexed alternative must carry a cheaper, comparable local quote.
const { groupKey, buildMatches } = require("./alternatives");
const original = (product, key) =>
  key === "cn"
    ? product.cnDescription
    : product.offers.find((o) => o.key === key).description;
let matches = 0;
for (const product of products) {
  for (const offer of product.offers) {
    if (!offer.alternatives) continue;
    matches++;
    const key = offer.key;
    const group = groupKey(original(product, key), offer, product.name);
    assert(
      group && offer.alternatives.length > 0 && offer.alternatives.length <= 3
    );
    assert.equal(offer.alternatives.length, new Set(offer.alternatives).size);
    let previous = 0;
    for (const id of offer.alternatives) {
      const other = unique.get(id);
      const alt = other.offers.find((o) => o.key === key);
      assert(alt && alt.price < offer.price && alt.price >= previous);
      assert.equal(alt.unit, offer.unit);
      assert.equal(groupKey(original(other, key), alt, other.name), group);
      previous = alt.price;
    }
  }
}
const testRows = [
  ["a", "Bowl", "us", 2, ""],
  ["b", "Bowl", "us", 1, ""],
  ["c", "Bowl", "gb", 0.4, ""],
  ["d", "Bowl", "us", 0.5, "3 件装"],
  ["e", "Plate", "us", 0.6, ""],
  ["f", "Bowl", "us", 0.2, "", true],
  ["g", "Bowl", "us", 0.1, "", false, "2027-07-01"],
  ["h", "Bowl", "us", 2, ""],
  ["i", "Bowl, outdoor, blue", "us", 0.15, ""],
].map(([id, description, key, price, unit, member, expires]) => ({
  id,
  name: id,
  description,
  offers: [{ key, price, unit, member, expires }],
}));
const cases = buildMatches(testRows, (p) => p.description);
assert.deepEqual(
  cases.get("us/a").map((m) => m.product.id),
  ["b"]
);
assert.equal(cases.size, 2);
assert.equal(
  groupKey("Frame, white", { key: "gb", unit: "" }, "BESTÅ"),
  undefined
);
console.log("Checked lower-price options for", matches, "local offers");
