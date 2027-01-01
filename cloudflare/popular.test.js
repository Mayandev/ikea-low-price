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
          assert.equal(url, origin + "/_i18n/" + id + ".json");
          return Response.json({
            [locale]:
              '<script id="__NEXT_DATA__" type="application/json">' +
              JSON.stringify(data) +
              "</script>",
          });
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
    const page = (locale === "zh-CN" ? "" : "/" + locale) + "/product/" + id;
    const html = await run(page + "?source=private");
    assert.equal(html.status, 200);
    assert.match(html.headers.get("content-type"), /^text\/html/);
    assert.equal(html.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.equal(html.headers.has("x-robots-tag"), false);
    assert.equal((await run(page, "HEAD")).body, null);
    assert.equal((await run(page, "POST")).status, 405);
    assert((await html.text()).includes(JSON.stringify(data)));
    for (const suffix of ["/", ".html"]) {
      const redirect = await run(page + suffix + "?market=jp");
      assert.equal(redirect.status, 308);
      assert.equal(
        redirect.headers.get("location"),
        origin + page + "?market=jp"
      );
    }
    assert.equal((await run("/_i18n/" + id + ".json")).status, 404);
    data.query.id = "00000002";
    assert.equal((await run()).status, 404);
    env.ASSETS.fetch = async () => new Response("absent", { status: 404 });
    assert.equal((await run()).status, 404);
    env.ASSETS.fetch = async () => new Response("invalid page");
    assert.equal((await run()).status, 503);
  }
});

const socialHtml = (path, data) =>
  [
    '<link rel="canonical" href="' + origin + path + '"/>',
    '<meta property="og:url" content="' + origin + path + '"/>',
    '<meta property="og:description" content="Sample page"/>',
    '<meta name="twitter:description" content="Sample page"/>',
    ...["og:image", "og:image:secure_url", "twitter:image"].map(
      (key) =>
        "<meta " +
        (key.startsWith("twitter:") ? "name" : "property") +
        '="' +
        key +
        '" content="' +
        origin +
        '/social/studio-en.jpg"/>'
    ),
    '<script id="__NEXT_DATA__" type="application/json">' +
      JSON.stringify(data).replaceAll("<", "\\u003c") +
      "</script>",
  ].join("");

test("product previews use a local, unconditional quote and a clean share URL", async () => {
  const id = "00488821",
    path = "/en/product/" + id;
  const product = {
    id,
    offers: [
      { key: "us", price: 149.99 },
      { key: "gb", member: true, price: 99 },
      { key: "de", expires: "2027-01-10", price: 89 },
      { key: "cn", unit: "2", price: 49 },
    ],
  };
  const html = socialHtml(path, {
    locale: "en",
    page: "/product/[id]",
    query: { id },
    props: { __N_SSG: true, pageProps: { product } },
  });
  const env = {
    ASSETS: {
      fetch: async (url) => {
        assert.equal(url, origin + "/_i18n/" + id + ".json");
        return Response.json({ en: html });
      },
    },
  };
  const run = async (query) =>
    (await worker.fetch(new Request(origin + path + "?" + query), env)).text();
  const local = await run("market=us&budget=76545&random=private");
  assert(local.includes('rel="canonical" href="' + origin + path + '"'));
  assert(
    local.includes(
      'property="og:url" content="' + origin + path + '?market=us"'
    )
  );
  assert.equal(local.split("IKEA US · $149.99 · Sample page").length, 3);
  assert.doesNotMatch(local, /76545|private/);
  for (const key of ["gb", "de", "cn"]) {
    const preview = await run("market=" + key);
    assert(
      preview.includes('content="IKEA ' + key.toUpperCase() + ' · Sample page"')
    );
  }
  for (const query of [
    "market=jp",
    "market=us&market=cn",
    "market=constructor",
    "market=%22%3E",
    "other=us",
  ])
    assert.equal(await run(query), html);
  for (const prefix of ["/_i18n/", "/%5fi18n/", "/_i18n%2f", "/%5Fi18%6E/"]) {
    const response = await worker.fetch(
      new Request(origin + prefix + id + ".json"),
      env
    );
    assert.equal(response.status, 404);
  }
});

test("shared room previews validate local slots and totals without leaking personal query parameters", async () => {
  const path = "/en/room-studio";
  const market = "us";
  const a = "00000001",
    b = "s00000002",
    c = "00000003",
    d = "00000004";
  const items = [
    {
      id: a,
      name: 'A & "B"',
      slots: { work: 0 },
      offers: [{ key: market, price: 12.3 }],
    },
    {
      id: b,
      name: "C",
      slots: { work: 1 },
      offers: [{ key: market, price: 10.09 }],
    },
  ];
  const decor = [c, d].map((id) => ({
    id,
    local: [{ market, price: 2.79, kind: "rug" }],
  }));
  const html = socialHtml(path, {
    page: "/room-studio",
    locale: "en",
    props: { pageProps: { market, items, decor } },
  });
  const env = {
    ASSETS: {
      fetch: async (url) => {
        if (url === origin + "/_i18n/studio-gb.json")
          return Response.json({
            market: "gb",
            items: items.map((p) => ({
              ...p,
              offers: [{ key: "gb", price: 5 }],
            })),
            decor: [
              { id: c, local: [{ market: "gb", price: 1.5, kind: "rug" }] },
            ],
          });
        if (url === origin + "/_i18n/studio-au.json")
          return new Response(null, { status: 404 });
        assert.equal(url, origin + path);
        return new Response(html, {
          headers: {
            "Content-Type": "text/html",
            ETag: "old",
            "Content-Length": "1111",
          },
        });
      },
    },
  };
  const request = (query, method = "GET") =>
    worker.fetch(new Request(origin + path + "?" + query, { method }), env);
  const query = "market=us&intent=work&set=" + [a, b, c].join(".");
  const response = await request(
    query + "&budget=private&photo=secret&width=522"
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("etag"), null);
  assert.equal(response.headers.get("content-length"), null);
  const result = await response.text();
  assert(result.includes('rel="canonical" href="' + origin + path + '"'));
  assert.equal(
    result.split("US · $25.18 · A &amp; &quot;B&quot; + C · Sample page")
      .length,
    3
  );
  assert.equal(result.split("/social/work-en.jpg").length, 4);
  assert(
    result.includes(
      'property="og:url" content="' +
        origin +
        path +
        "?" +
        query.replaceAll("&", "&amp;") +
        '"'
    )
  );
  assert.doesNotMatch(result, /private|secret|width=522/);
  assert.equal((await request(query, "HEAD")).body, null);
  const british = await (
    await request(query.replace("market=us", "market=gb"))
  ).text();
  assert(
    british.includes("GB · £11.50 · ") || british.includes("GB · £11.5 · ")
  );
  assert(!british.includes("US · $"));
  for (const invalid of [
    query + ".00000004",
    query + "&set=" + a,
    query + "&item=" + a,
    query + "&market=us",
    query + "&intent=work",
    query.replace("market=us", "market=au"),
    query.replace("work", "toString"),
    query.replace("work", "lounge"),
    query.replace(b, a),
    query.replace(b, "00000101"),
    query.replace(a + "." + b, b + "." + a),
    query.replace(b, "bad%22%3E"),
    query.replace(b + "." + c, c + "." + b),
  ])
    assert.equal(await (await request(invalid)).text(), html, invalid);
});

test("GLB compression honors the client, falls back and preserves native range reads", async () => {
  const path = origin + "/ar/models/01234567.glb";
  let calls = [];
  let missing = false;
  const env = {
    ASSETS: {
      fetch: async (request) => {
        const url = typeof request === "string" ? request : request.url;
        calls.push(url);
        if (url === origin + "/_i18n/mesh-01234567.bin")
          return missing
            ? new Response(null, { status: 404 })
            : new Response("compressed");
        return new Response("original");
      },
    },
  };
  for (const [accepted, shouldPack] of [
    ["gzip", true],
    ["br, gzip;q=0.5", true],
    ["gzip;q=0, br", false],
    ["gzip;q=0.00", false],
    ["identity", false],
    ["br", false],
  ]) {
    calls = [];
    const req = new Request(path + "?ref=private", {
      headers: { "Accept-Encoding": accepted },
    });
    const res = await worker.fetch(req, env);
    assert.equal(await res.text(), shouldPack ? "compressed" : "original");
    assert.equal(calls.length, 1);
    if (shouldPack) {
      assert.equal(calls[0], origin + "/_i18n/mesh-01234567.bin");
      assert.equal(res.headers.get("content-encoding"), "gzip");
      assert.equal(res.headers.get("vary"), "Accept-Encoding");
      assert.equal(res.headers.get("content-type"), "model/gltf-binary");
    }
  }
  const req = new Request(path, { headers: { "Accept-Encoding": "gzip" } });
  Object.defineProperty(req, "cf", {
    value: { clientAcceptEncoding: "identity" },
  });
  assert.equal(await (await worker.fetch(req, env)).text(), "original");
  const range = new Request(path, {
    headers: { "Accept-Encoding": "gzip", Range: "bytes=0-100" },
  });
  assert.equal(await (await worker.fetch(range, env)).text(), "original");
  missing = true;
  assert.equal(
    await (
      await worker.fetch(
        new Request(path, { headers: { "Accept-Encoding": "gzip" } }),
        env
      )
    ).text(),
    "original"
  );
  assert.equal(
    (await worker.fetch(new Request(origin + "/_i18n/mesh-01234567.bin"), env))
      .status,
    404
  );
});

test("GLB and Quick Look support single byte ranges even if Assets returns 200", async () => {
  const bytes = "0123456789";
  const env = {
    ASSETS: {
      fetch: async () =>
        new Response(bytes, {
          headers: {
            "Content-Type": "model/vnd.usdz+zip",
            ETag: '"v1"',
          },
        }),
    },
  };
  for (const ext of ["glb", "usdz"]) {
    const path = origin + "/ar/models/s12345678." + ext;
    const request = (range, tag) =>
      worker.fetch(
        new Request(path, {
          headers: {
            Range: range,
            "Accept-Encoding": "gzip",
            ...(tag ? { "If-Range": tag } : {}),
          },
        }),
        env
      );
    for (const [range, content, span] of [
      ["bytes=0-1", "01", "0-1"],
      ["bytes=8-", "89", "8-9"],
      ["bytes=-3", "789", "7-9"],
      ["bytes=7-100", "789", "7-9"],
      ["bytes=-100", "0123456789", "0-9"],
    ]) {
      const result = await request(range, '"v1"');
      assert.equal(result.status, 206);
      assert.equal(
        result.headers.get("Content-Range"),
        "bytes " + span + "/10"
      );
      assert.equal(
        result.headers.get("Content-Length"),
        String(content.length)
      );
      assert.equal(result.headers.get("Accept-Ranges"), "bytes");
      assert.equal(result.headers.get("ETag"), '"v1"');
      assert.equal(result.headers.has("Content-Encoding"), false);
      assert.equal(await result.text(), content);
    }
    for (const range of ["bytes=10-", "bytes=-0"]) {
      const result = await request(range);
      assert.equal(result.status, 416);
      assert.equal(result.headers.get("Content-Range"), "bytes */10");
      assert.equal(await result.text(), "");
    }
    for (const [range, tag] of [
      ["bytes=1-2", '"stale"'],
      ["bytes=2-3", 'W/"v1"'],
      ["bytes=-"],
      ["bytes=4-2"],
      ["bytes=0-1,5-6"],
    ]) {
      const result = await request(range, tag);
      assert.equal(result.status, 200);
      assert.equal(await result.text(), bytes);
    }
  }
});
