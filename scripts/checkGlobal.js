const assert = require("assert").strict;
const { validate, snapshot } = require("./sync-global");
const {
  trend,
  priceUnit,
  priceKind,
  recentAddition,
} = require("./priceHistory");
const data = require("../data/global.json");
const markets = require("../data/markets.json");
const products = require("../public/market-index.json");
const unique = new Map(products.map((p) => [p.id, p]));
assert.equal(products.length, unique.size);
const chinaHistory = require("../data/cn-history.json");
const meta = require("../data/index-meta.json");
for (const [code, rows] of Object.entries(data.history)) {
  const [key, id] = code.split("/");
  assert(markets[key] && /^s?\d{8}$/.test(id) && rows.length, code);
  let previous = "";
  for (const row of rows) {
    const [day, price, kind, unit] = row;
    assert(
      day > previous && day <= data.date && /^\d{4}-\d{2}-\d{2}$/.test(day),
      code
    );
    assert(Number.isFinite(price) && price > 0, code);
    // The first global import contained just day and price.
    assert(
      row.length === 2 || (kind === "REG" && typeof unit === "string"),
      code
    );
    previous = day;
  }
}
function checkAdded(offer, rows, date) {
  assert.equal(offer.comparableSince, trend(rows).comparableSince);
  const first = rows[0][0];
  const cutoff = new Date(Date.parse(date) - 29 * 86400000)
    .toISOString()
    .slice(0, 10);
  const recent =
    first > meta.started[offer.key] && first >= cutoff && first <= date;
  assert.equal(offer.added, recent ? first : undefined);
}
let count = 0;
for (const [key, market] of Object.entries(markets)) {
  const rows = data.entries[key];
  validate(key, rows, rows.length);
  count += rows.length;
  for (const r of rows) {
    const p = unique.get(r.id);
    const offer = p.offers.find((o) => o.key === key);
    assert.equal(offer.price, r.price);
    assert(
      Math.abs(
        offer.cny -
          (r.price * data.exchange.rates.CNY) /
            data.exchange.rates[market.currency]
      ) < 0.00501
    );
    checkAdded(offer, data.history[key + "/" + r.id], data.date);
    const last = data.history[key + "/" + r.id].slice(-1)[0];
    assert.deepEqual(last.slice(0, 2), [data.date, r.price]);
    if (last.length > 2) assert.equal(last[3], priceUnit(r.displayPrice));
    assert(p.offers.every((o, i) => !i || o.cny >= p.offers[i - 1].cny));
  }
  const row = rows[0];
  assert.throws(() => validate(key, [row, row], 2), /duplicate/);
  assert.throws(() => validate(key, [row], 2), /incomplete/);
  assert.throws(() => validate(key, [{ ...row, price: 0 }], 1), /price/);
  assert.throws(() => validate(key, [{ ...row, currency: "XXX" }], 1), /price/);
}
const china = require("../public/data.json");
for (const row of china.products) {
  const offer = unique.get(row.id)?.offers.find((o) => o.key === "cn");
  if (!row.verified) {
    assert(!offer, row.id + " archived price");
    continue;
  }
  checkAdded(offer, chinaHistory[row.id], china.date);
  assert.equal(chinaHistory[row.id].slice(-1)[0][2], priceKind(row));
  count++;
  assert.equal(offer.price, row.price);
  assert.equal(offer.cny, row.price);
  assert.equal(offer.unit, row.unit);
  assert.equal(!!offer.member, row.member);
}
const before = ["2026-01-01", 100, "REG", ""];
const after = ["2026-01-08", 80, "REG", ""];
const consecutive = ["2026-01-02", 80, "REG", ""];
// Importing a catalogue, repricing or relisting an old article cannot create a new arrival.
assert.deepEqual(recentAddition([before, after], before[0], after[0]), {});
assert.deepEqual(recentAddition([after], before[0], before[0]), {});
assert.deepEqual(recentAddition([after], before[0], "2026-02-06"), {
  added: after[0],
});
assert.deepEqual(recentAddition([after], before[0], "2026-02-07"), {});
assert.deepEqual(
  recentAddition([after, ["2026-02-18", 75]], before[0], "2026-02-18"),
  {}
);
assert.deepEqual(trend([before, consecutive]).drop, {
  since: before[0],
  previous: 100,
});
for (const series of [
  [before],
  [before, after],
  [after, ["2026-01-12", 90, "REG", ""]],
  [before, ["2026-01-08", 80, "FAM", ""]],
  [before, ["2026-01-08", 80, "REG", "2 pack"]],
  [before, ["2026-02-15", 80, "REG", ""]],
  [before, ["2026-01-18", 80, "REG", ""]],
])
  assert(!trend(series).drop);
assert.equal(
  count,
  products.reduce((sum, p) => sum + p.offers.length, 0)
);
const rerun = snapshot(data, data.entries, data.exchange, data.date);
assert.deepEqual(rerun.history, data.history);
const nextDay = new Date(Date.parse(data.date) + 86400000)
  .toISOString()
  .slice(0, 10);
const next = snapshot(data, data.entries, data.exchange, nextDay);
const code = "jp/" + data.entries.jp[0].id;
assert.equal(next.history[code].length, data.history[code].length + 1);
assert.throws(
  () => snapshot(data, { ...data.entries, gb: [] }, data.exchange, nextDay),
  /drop/
);
console.log(
  "Validated",
  count,
  "prices across",
  products.length,
  "products plus daily history and failure cases"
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
