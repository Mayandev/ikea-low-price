// Exercise the actual pinned snapshot, then corrupt a minimal copy in memory.
// No requests are made once the pinned asset is cached.
const assert = require("assert").strict;
const fs = require("fs");
const path = require("path");
const { gzipSync, gunzipSync } = require("zlib");
const { createHash } = require("crypto");
const { loadFeed, decodeFeed } = require("./feed");
const manifest = require("../data/release.json");

const { entries, china, history, furniture } = loadFeed();
const count = Object.values(entries).reduce(
  (n, rows) => n + rows.length,
  Object.values(furniture).reduce(
    (n, shelf) => n + shelf.items.length,
    china.verified
  )
);
assert.equal(Object.keys(history).length, count);
for (const p of china.products)
  assert.equal(!!history["cn/" + p.id], p.verified);

const bytes = fs.readFileSync(
  path.join(__dirname, "../data/.feed", manifest.sha256 + ".json.gz")
);
assert.throws(() => decodeFeed(bytes.slice(1), manifest), /checksum mismatch/);
assert.throws(
  () => decodeFeed(bytes, { ...manifest, sha256: "../untrusted" }),
  /Invalid feed hash/
);
assert.throws(
  () => decodeFeed(bytes, { ...manifest, date: "2026-02-31" }),
  /Invalid date/
);
for (const revision of [
  "",
  "main",
  "../contents",
  "0".repeat(40) + "&ref=main",
]) {
  assert.throws(() => decodeFeed(bytes, { ...manifest, revision }), /revision/);
}
const fixture = JSON.parse(gunzipSync(bytes));
const complete = JSON.parse(gunzipSync(bytes));
delete fixture.furniture;
for (const rows of Object.values(fixture.entries)) rows.length = 1;
fixture.china.products = [china.products.find((p) => p.verified)];
fixture.china.verified = 1;
const ids = [
  ...Object.entries(fixture.entries),
  ["cn", fixture.china.products],
].map(([key, [p]]) => key + "/" + p.id);
for (const field of ["charts", "stats"])
  fixture[field] = Object.fromEntries(
    ids.map((id) => [id, fixture[field][id]])
  );
function check(edit) {
  const feed = JSON.parse(JSON.stringify(fixture));
  edit(feed);
  const payload = gzipSync(JSON.stringify(feed));
  const sha256 = createHash("sha256").update(payload).digest("hex");
  return decodeFeed(payload, { ...manifest, sha256 });
}
const jp = "jp/" + fixture.entries.jp[0].id;
const day = (ago) =>
  new Date(Date.parse(fixture.date) - ago * 86400000)
    .toISOString()
    .slice(0, 10);
const run = (start, end) => [day(start), day(end), 123, "REG", ""];
const expanded = check((feed) => {
  const p = feed.entries.jp[0];
  feed.started.jp = day(92);
  feed.stats[jp] = { history: true };
  feed.charts[jp] = [run(89, 88), [day(0), day(0), p.price, "REG", p.unit]];
});
assert.deepEqual(
  expanded.history[jp].map(([d]) => d),
  [day(89), day(88), day(0)]
);
const withoutTickets = check((f) => {
  delete f.china.products[0].lowPrice;
  delete f.entries.jp[0].lowPrice;
});
assert.equal(withoutTickets.entries.jp[0].lowPrice, undefined);
const withSignals = check((f) => {
  f.china.products[0].lowPrice = true;
  f.entries.jp[0].lowPrice = true;
  f.china.products[0].popularity = { category: "餐具热销榜", rank: 1 };
  f.entries.jp[0].popularity = { reviews: 365 };
});
assert.equal(withSignals.china.products[0].lowPrice, true);
assert.equal(withSignals.entries.jp[0].lowPrice, true);
assert.equal(withSignals.china.products[0].popularity.rank, 1);
assert.equal(withSignals.entries.jp[0].popularity.reviews, 365);
for (const [edit, error] of [
  [(f) => (f.entries.jp[0].lowPrice = "true"), /Invalid low-price marker/],
  [(f) => (f.china.products[0].lowPrice = {}), /Invalid low-price marker/],
  [(f) => (f.entries.jp[0].popularity = { reviews: -1 }), /review count/],
  [
    (f) => (f.entries.jp[0].popularity = { reviews: 12, raw: 1 }),
    /Unexpected feed fields/,
  ],
  [
    (f) => (f.china.products[0].popularity = { category: "", rank: 2 }),
    /category rank/,
  ],
  [
    (f) => (f.china.products[0].popularity = { category: "test", rank: 0 }),
    /category rank/,
  ],
  [(f) => (f.entries.jp[0].currency = "EUR"), /Wrong currency/],
  [(f) => (f.entries.jp[0].url = "https://example.org"), /product URL/],
  [
    (f) => (f.entries.jp[0].image = "https://www.ikea.com.example.org"),
    /image URL/,
  ],
  [(f) => (f.entries.jp[0].price += 1), /current quote/],
  [(f) => f.entries.jp.push(f.entries.jp[0]), /duplicate ID/],
  [(f) => f.charts[jp].unshift(run(90, 90)), /chart range/],
  [(f) => f.charts[jp].push(run(0, 0)), /chart range/],
  [(f) => (f.charts[jp] = [run(0, 1)]), /chart range/],
  [(f) => (f.charts["cn/unused"] = [run(0, 0)]), /inactive quote/],
  [
    (f) => (f.china.products[0].private = "not for display"),
    /Unexpected feed fields/,
  ],
  [(f) => (f.stats[jp].archive = []), /Unexpected offer fields/],
])
  assert.throws(() => check(edit), error);
for (const [key, shelf] of Object.entries(furniture)) {
  const sample = shelf.items[0];
  if (!sample) continue;
  const code = key + "/" + sample.id;
  const tryWith = (edit) =>
    check((f) => {
      const p = { ...sample };
      f.furniture = { [key]: { ...shelf, items: [p] } };
      f.charts[code] = complete.charts[code];
      f.stats[code] = complete.stats[code];
      edit(p, f);
    });
  assert.deepEqual(tryWith(() => {}).history[code], history[code]);
  for (const [edit, error] of [
    [(p) => (p.raw = {}), /Unexpected feed fields/],
    [(p) => (p.currency = "ZZZ"), /Wrong currency/],
    [(p) => (p.family = "bogus"), /Unknown furniture type/],
    [(p) => (p.outer = ["width", 90, 75]), /Invalid assembled dimensions/],
    [(p) => (p.outer = [120, -1, 75]), /Invalid assembled dimensions/],
    [(p) => (p.outer = [120, 70, 75, 0]), /Invalid assembled dimensions/],
    [(p) => (p.fresh = 1), /Unexpected furniture flag/],
    [(p) => (p.url = p.url.replace("/p/", "/p/../")), /product URL/],
    [
      (p) => (p.image = p.image.replace("/products/", "/products/extra/")),
      /image URL/,
    ],
    [(p) => (p.price += 1), /current quote/],
    [(p, f) => f.furniture[key].items.push(p), /duplicate ID/],
    [(p, f) => (f.furniture[key].date = "2100-01-01"), /furniture date/],
    [
      (p, f) =>
        (p.id = (key === "cn" ? f.china.products : f.entries[key])[0].id),
      /duplicate ID/,
    ],
  ])
    assert.throws(() => tryWith(edit), error);
}
console.log(
  "Verified pinned display feed:",
  count,
  "quotes, bounded charts and rejection cases"
);
