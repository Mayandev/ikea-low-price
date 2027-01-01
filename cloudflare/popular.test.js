// node --test cloudflare/popular.test.js (Node 22.13+)
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { MarketPopularity } from "./popular.js";

const origin = "https://furniradar.com";
const products = [
  { id: "00000001", offers: [{ key: "cn" }, { key: "jp" }] },
  { id: "s00000020", offers: [{ key: "cn" }] },
  { id: "00000003", offers: [{ key: "cn" }] },
];

function setup(t) {
  const objects = new Map();
  const env = {
    ASSETS: {
      fetch: (url) =>
        url === origin + "/market-index.json"
          ? Response.json(products)
          : new Response("static", { status: 404 }),
    },
    POPULAR_LIMIT: { limit: () => ({ success: true }) },
    POPULAR: {
      getByName(market) {
        if (!objects.has(market)) {
          const db = new DatabaseSync(":memory:");
          t.after(() => db.close());
          let alarm = null;
          const storage = {
            sql: {
              exec(query, ...params) {
                const rows = db.prepare(query).all(...params);
                return { toArray: () => rows };
              },
            },
            getAlarm: () => alarm,
            setAlarm: (timestamp) => {
              alarm = timestamp;
            },
          };
          const counter = new MarketPopularity({ storage });
          objects.set(market, {
            db,
            counter,
            storage,
            fetch: (...args) => counter.fetch(new Request(...args)),
          });
        }
        return objects.get(market);
      },
    },
  };
  const api = (market, init) =>
    worker.fetch(new Request(origin + "/api/popular/" + market, init), env);
  const post = (data, headers, market = "cn") =>
    api(market, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json", ...headers },
      body: typeof data === "string" ? data : JSON.stringify(data),
    });
  const record = async (id, action) => {
    assert.equal((await post({ id, action })).status, 204);
  };
  const read = async (market = "cn") => (await api(market)).json();
  return { env, objects, api, post, record, read };
}

test("rank actual local events, hide sparse products and remove inactive products", async (t) => {
  const { read, record, objects } = setup(t);
  const [a, b, c] = products.map((p) => p.id);
  await record(a, "save");
  await record(a, "click");
  assert.deepEqual(await read(), { items: [], days: 30 });
  await record(a, "save");
  for (let i = 0; i < 3; i++) await record(b, "click");
  for (let i = 0; i < 4; i++) await record(c, "view");
  // A once-active product has been removed by a catalogue release.
  objects
    .get("cn")
    .db.prepare("INSERT INTO activity VALUES (?, '99999999', 100, 0, 0)")
    .run(Math.floor(Date.now() / 86400000));
  assert.deepEqual(await read(), {
    days: 30,
    items: [
      { id: a, views: 0, saves: 2, clicks: 1 },
      { id: b, views: 0, saves: 0, clicks: 3 },
      { id: c, views: 4, saves: 0, clicks: 0 },
    ],
  });
  assert.deepEqual(await read("jp"), { items: [], days: 30 });
});

test("UTC calendar days roll over independently of alarm delivery", async (t) => {
  const { record, read, objects } = setup(t);
  const day = 86400000;
  let now = 12345;
  t.mock.method(Date, "now", () => now);
  const id = products[0].id;
  await record(id, "save");
  now = 29 * day;
  await record(id, "view");
  await record(id, "click");
  assert.equal((await read()).items.length, 1);
  const { storage, counter, db } = objects.get("cn");
  assert.equal(storage.getAlarm(), 30 * day);
  now = 30 * day;
  assert.equal((await read()).items.length, 0);
  const count = () => db.prepare("SELECT COUNT(*) AS n FROM activity").get().n;
  assert.equal(count(), 2);
  await counter.alarm();
  assert.equal(count(), 1);
  assert.equal(storage.getAlarm(), 59 * day);
  now = 59 * day;
  await counter.alarm();
  assert.equal(count(), 0);
});

test("validate origin, action and local offer, limit bursts and isolate API outages", async (t) => {
  const { post, api, env, read } = setup(t);
  const ok = { id: products[1].id, action: "view" };
  assert.equal((await post(ok, { origin: "https://example.com" })).status, 403);
  assert.equal(
    (await post(ok, { "Sec-Fetch-Site": "cross-site" })).status,
    403
  );
  assert.equal((await post(ok, { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post(ok, {}, "jp")).status, 400);
  for (const data of [
    "{",
    " ".repeat(129),
    { ...ok, price: 50 },
    { ...ok, id: "12345678" },
    { ...ok, action: "other" },
  ]) {
    assert.equal((await post(data)).status, 400);
  }
  assert.equal((await api("cn", { method: "PUT" })).status, 405);
  env.POPULAR_LIMIT.limit = () => ({ success: false });
  assert.equal((await post(ok)).status, 429);
  assert.equal((await read()).items.length, 0);
  env.POPULAR.getByName = () => {
    throw new Error("Storage unavailable");
  };
  assert.equal((await api("cn")).status, 503);
  assert.equal((await api("unknown")).status, 404);
  assert.equal(
    await (await worker.fetch(new Request(origin + "/missing"), env)).text(),
    "static"
  );
});

test("upgrade production HTTP before static assets or activity handling", async () => {
  for (const [method, path, code] of [
    ["GET", "/", 301],
    ["HEAD", "/sitemap.xml", 301],
    ["GET", "/en/product/80585026?market=de&ref=a%2Bb", 301],
    ["GET", "//other.example/?a=1", 301],
    ["POST", "/api/popular/cn", 308],
  ]) {
    const req = new Request("http://furniradar.com" + path, { method });
    const response = await worker.fetch(req, {});
    assert.equal(response.status, code);
    assert.equal(response.headers.get("Location"), origin + path);
  }
});

test("HTTPS and local development pass through to the assets binding", async () => {
  for (const url of [origin + "/ikea-ar/gb", "http://localhost:8787/"]) {
    const req = new Request(url);
    const env = { ASSETS: { fetch: (request) => new Response(request.url) } };
    const response = await worker.fetch(req, env);
    assert.equal(await response.text(), url);
  }
});

test("product data mirrors only public page props for this build and locale", async () => {
  const id = "s00000001";
  const props = { pageProps: { product: { id }, sources: [] }, __N_SSG: true };
  for (const locale of ["zh-CN", "en", "ja", "de-DE"]) {
    const path = "/_next/data/a_12-B/" + locale + "/product/" + id + ".json";
    const data = {
      buildId: "a_12-B",
      locale,
      page: "/product/[id]",
      query: { id },
      props,
    };
    let requests = 0;
    const env = {
      ASSETS: {
        fetch: async (url) => {
          requests++;
          assert.equal(
            url,
            origin + (locale === "zh-CN" ? "" : "/" + locale) + "/product/" + id
          );
          return new Response(
            '<script id="__NEXT_DATA__" type="application/json">' +
              JSON.stringify(data) +
              "</script>"
          );
        },
      },
    };
    const run = (link = path, method = "GET") =>
      worker.fetch(
        new Request(origin + link, {
          method,
          headers: { cookie: "do-not-forward=1" },
        }),
        env
      );
    const ok = await run(path + "?private=hidden");
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), props);
    assert.equal(ok.headers.get("x-robots-tag"), "noindex");
    assert.match(ok.headers.get("cache-control"), /immutable/);
    assert.equal((await run(path, "HEAD")).body, null);
    assert.equal((await run(path, "POST")).status, 405);
    const stale = await run(path.replace("a_12-B", "another"));
    assert.equal(stale.status, 404);
    assert.equal(stale.headers.get("cache-control"), "no-store");
    assert.equal(requests, 3);
    data.query.id = "00000002";
    assert.equal((await run()).status, 404);
    env.ASSETS.fetch = async () => new Response("absent", { status: 404 });
    assert.equal((await run()).status, 404);
    env.ASSETS.fetch = async () => new Response("invalid page");
    assert.equal((await run()).status, 503);
  }
});
