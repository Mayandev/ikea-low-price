const assert = require("assert").strict;
const data = require("../data/.feed/display.json");
const products = require("../public/market-index.json");
const unique = new Map(products.map((p) => [p.id, p]));
const markets = require("../data/markets.json");
const meta = require("../data/index-meta.json");
const china = data.china;
const originals = require("../data/cn-originals.json");
assert.equal(unique.size, products.length);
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
  for (const r of rows) {
    const p = unique.get(r.id);
    const offer = p?.offers.find((o) => o.key === key);
    if (key === "cn" && !r.verified) {
      assert(!offer, r.id);
      continue;
    }
    count++;
    assert.equal(offer.price, r.price);
    assert.equal(offer.unit, r.unit);
    if (key !== "cn") assert.equal(offer.description, r.description);
    const currency = key === "cn" ? "CNY" : markets[key].currency;
    assert(
      Math.abs(offer.cny - (r.price * meta.rates.CNY) / meta.rates[currency]) <
        0.00501
    );
    assert(p.offers.every((o, i) => !i || o.cny >= p.offers[i - 1].cny));
    if (key === "cn") assert.equal(!!offer.member, r.member);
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
    : data.entries[key].find((row) => row.id === product.id).description;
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
