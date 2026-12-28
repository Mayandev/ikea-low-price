const assert = require("assert").strict;
const { validate, snapshot } = require("./sync-global");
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
    assert.deepEqual(data.history[key + "/" + r.id].slice(-1), [
      [data.date, r.price],
    ]);
    assert(p.offers.every((o, i) => !i || o.cny >= p.offers[i - 1].cny));
  }
  const row = rows[0];
  assert.throws(() => validate(key, [row, row], 2), /duplicate/);
  assert.throws(() => validate(key, [row], 2), /incomplete/);
  assert.throws(() => validate(key, [{ ...row, price: 0 }], 1), /price/);
  assert.throws(() => validate(key, [{ ...row, currency: "XXX" }], 1), /price/);
}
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
