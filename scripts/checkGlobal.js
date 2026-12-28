const assert = require("assert").strict;
const { validate, snapshot } = require("./sync-global");
const { trend, priceUnit } = require("./priceHistory");
const data = require("../data/global.json");
const markets = require("../data/markets.json");
const products = require("../public/market-index.json");
const unique = new Map(products.map((p) => [p.id, p]));
assert.equal(products.length, unique.size);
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
  count++;
  assert.equal(offer.price, row.price);
  assert.equal(offer.cny, row.price);
  assert.equal(offer.unit, row.unit);
  assert.equal(!!offer.member, row.member);
}
const before = ["2026-01-01", 100, "REG", ""];
const after = ["2026-01-08", 80, "REG", ""];
assert.deepEqual(trend([before, after]).drop, {
  since: before[0],
  previous: 100,
});
for (const series of [
  [before],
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
