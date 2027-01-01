// Read-only checks against Workers, with opt-in alias checks after cutover. Do not follow redirects
// when validating aliases: the path and query must survive the first hop.
const assert = require("assert").strict;
const checkLowPrice = require("./checkLowPrice");
const checkTicket = require("./checkTicket");
const fetch = require("node-fetch");
const { origin, locales, localPath } = require("./site");
const marketKeys = ["cn", ...Object.keys(require("../data/markets.json"))];
const release = process.argv.includes("--release");
const expectedBuild = release
  ? process.env.EXPECTED_BUILD_ID ||
    require("fs").readFileSync(".next/BUILD_ID", "utf8").trim()
  : null;
const target = release
  ? origin
  : new URL(process.env.CHECK_ORIGIN || origin).origin;
const aliases = [];
if (release) aliases.push(origin.replace(/^https:/, "http:"));
if (process.argv.includes("--www")) aliases.push("https://www.furniradar.com");
if (process.argv.includes("--netlify"))
  aliases.push("https://ikea-lp.netlify.app");
const measurementId =
  process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS || "G-608XD1X6ET";
async function get(path) {
  const r = await fetch(target + path, { redirect: "manual", timeout: 15000 });
  assert.equal(r.status, 200, path + " HTTP " + r.status);
  return r.text();
}
async function check() {
  assert((await get("/favicon/furniradar.svg?v=2")).includes("<svg"));
  const font = await fetch(target + "/fonts/figtree-latin-v6.woff2", {
    timeout: 15000,
  });
  assert.equal(font.status, 200);
  assert.equal((await font.buffer()).subarray(0, 4).toString(), "wOF2");
  const robots = await get("/robots.txt");
  assert(
    robots.includes("Sitemap: " + origin + "/sitemap.xml"),
    "Wrong sitemap in robots.txt"
  );
  const xml = await get("/sitemap.xml");
  const pages = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
  assert(
    pages.length && pages.every((p) => p.startsWith(origin + "/")),
    "Check sitemap origins"
  );
  for (const locale of locales) {
    for (const key of marketKeys) {
      const catalog = origin + localPath(locale, "/furniture/" + key);
      assert(
        pages.includes(catalog),
        "Missing furniture page in sitemap: " + catalog
      );
    }
    const studio = origin + localPath(locale, "/room-studio");
    assert(
      pages.includes(studio),
      "Missing room planner in sitemap: " + studio
    );
    const guide = origin + localPath(locale, "/ikea-ar");
    assert(pages.includes(guide), "Missing AR guide in sitemap: " + guide);
  }
  const product = pages.find((p) => p.startsWith(origin + "/en/product/"));
  assert(product, "Missing English product page");
  const path = new URL(product).pathname;
  const products = JSON.parse(await get("/market-index.json"));
  const localCatalogs = new Map();
  for (const key of marketKeys) {
    const slice = JSON.parse(await get("/browse/" + key + ".json"));
    const expected = products
      .filter((p) => p.offers.some((o) => o.key === key))
      .map((p) => [p.id, p.offers.find((o) => o.key === key)]);
    assert(
      slice.every((p) => p.offers.length === 1 && p.offers[0].key === key),
      key
    );
    assert.deepEqual(
      slice.map((p) => [p.id, p.offers[0]]),
      expected,
      key + " regional quotes"
    );
    const models = require("../data/ar-models.json");
    assert.deepEqual(
      JSON.parse(await get("/browse/ar-" + key + ".json")),
      slice.filter((p) => p.size && models[p.id]),
      key + " AR catalog"
    );
    localCatalogs.set(key, slice);
  }
  function checkCards(page, html, market, ids) {
    const quotes = new Map(
      localCatalogs.get(market).map((p) => [p.id, p.offers[0]])
    );
    const cards =
      html.match(
        /<article class="(?:product-card|ar-finder-card)">[\s\S]*?<\/article>/g
      ) || [];
    assert.equal(cards.length, ids.length, page + " initial cards");
    for (const [i, id] of ids.entries()) {
      assert(
        cards[i].includes("/product/" + id + "?market=" + market),
        page + " missing article " + id
      );
      assert(quotes.has(id), page + " missing quote " + id);
      checkTicket(cards[i], quotes.get(id), page + " " + id);
    }
  }
  const { furniturePages } = require("./furnitureCatalog");
  const furniture = furniturePages(products);
  for (const { path } of furniture)
    for (const locale of locales)
      assert(
        pages.includes(origin + localPath(locale, path)),
        "Missing localized collection " + locale + path
      );
  const regionalExamples = ["cn", "us"].flatMap((key) => {
    const match = products.find(
      (p) => p.size && p.offers.some((o) => o.key === key && o.family)
    );
    return match
      ? [localPath(key === "cn" ? "zh-CN" : "en", "/product/" + match.id)]
      : [];
  });
  const chinaIds = products
    .filter((p) => p.offers.some((o) => o.key === "cn"))
    .map((p) => p.id)
    .sort();
  assert(
    products.some((p) => path.endsWith("/" + p.id)),
    "Search index mismatch"
  );
  const productsForGuide = products
    .filter((p) => p.offers.some((o) => o.key === "cn" && !o.family))
    .map((p) => p.id)
    .sort();
  if (release) {
    const activity = JSON.parse(await get("/api/popular/cn"));
    assert.equal(activity.days, 30);
    assert(Array.isArray(activity.items));
    assert(activity.items.every((row) => chinaIds.includes(row.id)));
  }
  for (const page of [
    "/",
    "/en",
    "/ja",
    "/de-DE",
    "/furniture/cn",
    "/en/furniture/us",
    "/en/furniture/gb",
    "/en/furniture/au",
    "/ja/furniture/jp",
    "/de-DE/furniture/de",
    ...[
      "/furniture/cn/bedroom",
      "/ja/furniture/jp/work",
      "/en/furniture/us/living",
      "/en/furniture/gb/dining",
      "/de-DE/furniture/de/storage",
      "/en/furniture/au/decor",
    ].filter((p) => pages.includes(origin + p)),
    ...regionalExamples,
    "/ikea-ar",
    "/en/ikea-ar",
    "/room-studio",
    "/en/room-studio",
    "/ja/room-studio",
    "/de-DE/room-studio",
    "/en/ikea-ar/gb",
    "/en/ikea-ar/gb/storage/page/2",
    "/en/ikea-ar/au/page/2",
    "/ikea-ar/cn/seating",
    "/de",
    "/cn",
    "/ja/compare",
    "/en/category/storage",
    "/category/decoration",
    "/budget/cn/up-to-10",
    "/ideas/cn/rental",
    "/alternatives/cn",
    "/rankings/cn/value",
    "/rankings/cn/popular",
    "/en/rankings/us/popular",
    "/de-DE/alternatives/de",
    "/en/ideas/us/desk",
    "/en/budget/us/furniture-up-to-50",
    path,
  ]) {
    const html = await get(page);
    checkLowPrice(page, html);
    assert(
      html.includes('id="local-filters"'),
      page + " missing private filter handling"
    );
    assert(
      !/"(?:changes|history)"\s*:\s*\[|"charts"\s*:/.test(html),
      page + " exposes daily prices"
    );
    assert(
      html.includes('href="/favicon/furniradar.svg?v=2"'),
      page + " missing favicon"
    );
    assert(html.includes('class="price-tag"'), page + " missing prices");
    assert(
      !html.includes("/_next/image?"),
      "Image optimizer required by " + page
    );
    const data = JSON.parse(
      html.match(/<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/)[1]
    );
    if (release) {
      assert.equal(
        data.buildId,
        expectedBuild,
        page + " still serves " + data.buildId
      );
      if (data.page === "/" || page.includes("/furniture/")) {
        const head = html
          .split("</head>")[0]
          .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/g, "");
        assert(head.includes('<style id="critical-css">'), page);
        const links = head.match(/<link rel="stylesheet"[^>]*>/g) || [];
        assert.equal(links.length, 1, page + " unexpected stylesheet count");
        assert(
          links[0].includes('media="print"') && links[0].includes("onload="),
          page + " missing deferred stylesheet"
        );
      }
    }
    if (page.includes("/furniture/")) {
      const { initial, summary, market, room } = data.props.pageProps;
      const items = initial.flat();
      assert(
        summary.count >= items.length && summary.series >= initial.length,
        page
      );
      const [, key, section = "all"] = page.match(
        /\/furniture\/([a-z]+)(?:\/([a-z]+))?$/
      );
      assert.equal(market, key, page);
      assert.equal(room, section, page);
      checkCards(
        page,
        html,
        market,
        initial.map((group) => group[0].id)
      );
      assert(
        items.length &&
          items.every(
            (p) => p.offers.length === 1 && p.offers[0].key === market
          ),
        page
      );
      const local = products.filter((p) =>
        p.offers.some((o) => o.family && o.key === market)
      );
      if (room === "all") {
        assert.equal(
          localCatalogs.get(market).filter((p) => p.offers[0].family).length,
          local.length,
          page
        );
      } else {
        assert(html.includes('src="/furniture/' + room + '.webp"'), page);
        assert(html.includes('"BreadcrumbList"'), page);
        assert(
          items.some((p) => p.offers[0].family),
          page
        );
      }
    }
    if (page.includes("/ikea-ar")) {
      const { cards, items, summary } = data.props.pageProps;
      assert(
        !items && cards.length > 0 && cards.length <= 12,
        page + " unexpected AR bootstrap"
      );
      assert(!html.includes('name="robots" content="noindex'), page);
      assert(html.includes('class="ar-finder-card'), page + " no AR products");
      checkCards(
        page,
        html,
        summary.market,
        cards.map((row) => row[0])
      );
      const schema = JSON.parse(
        html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]
      );
      assert.equal(schema["@type"], "CollectionPage", page);
      assert.equal(schema.url, origin + page, page);
      const first = schema.mainEntity.itemListElement[0];
      assert(
        first && pages.includes(first.url),
        page + " product missing from sitemap"
      );
      const href = new URL(first.url).pathname;
      assert(
        html.includes('href="' + href + "?market="),
        page + " missing " + href
      );
    }
    if (page === "/category/decoration") {
      assert(
        html.includes('class="directory-thumb"'),
        "Missing directory images"
      );
      const cnDecor = products.filter(
        (p) => p.category === "装饰" && p.offers.some((o) => o.key === "cn")
      );
      const series = new Set(
        cnDecor.map((p) => JSON.stringify([p.label, p.name]))
      );
      assert.equal(
        (html.match(/<li>/g) || []).length,
        series.size,
        "Wrong number of series"
      );
    }
    if (page.includes("/alternatives/")) {
      assert(html.includes('class="pair-product"'), page + " no product pairs");
      assert(
        data.props.pageProps.pairs.length,
        page + " missing comparison data"
      );
    }
    if (page.includes("/ideas/")) {
      assert(
        html.includes('class="pick-item"') &&
          html.includes('class="budget-toggle"'),
        page + " missing planner"
      );
    }
    if (page === "/cn") {
      const { products } = data.props.pageProps;
      assert.deepEqual(
        products
          .filter((p) => p.verified)
          .map((p) => p.id)
          .sort(),
        productsForGuide
      );
      assert.equal(products.filter((p) => p.original).length, 156);
      assert(
        html.includes("https://www.ikea.cn/cn/zh/p/"),
        "Missing CN product links"
      );
      if (products[0].image.startsWith("/")) await get(products[0].image);
    }
    const route =
      data.locale === "zh-CN" ? "/zh-CN" + (page === "/" ? "" : page) : page;
    const payload = JSON.parse(
      await get("/_next/data/" + data.buildId + route + ".json")
    );
    assert.deepEqual(
      payload.pageProps,
      data.props.pageProps,
      "Wrong route data for " + page
    );
    if (page === path) {
      assert(
        html.includes('id="price-watch"') &&
          html.includes('class="price-history"'),
        "Missing local price history or watch"
      );
      const chunk = html.match(/src="(\/_next\/static\/[^"]+\.js)"/);
      assert(
        chunk && (await get(chunk[1])).length > 100,
        "Missing client javascript"
      );
    }
    assert(
      html.includes('rel="canonical" href="' + origin + page + '"'),
      "Wrong canonical " + page
    );
    assert(
      html.includes('id="site-analytics"') &&
        html.includes("gtag/js?id=" + measurementId),
      "Missing GA4 tag " + page
    );
  }
  for (const missingPath of [
    "/product/00000000",
    "/_next/data/obsolete/zh-CN/product/00488821.json",
    "/furniture/unknown",
    "/furniture/cn/unknown",
    "/furniture/cn/work/invalid",
    "/ikea-ar/cn/page/9999",
    "/data.json",
    "/catalog.json",
    "/roomMap.json",
  ]) {
    const missing = await fetch(target + missingPath, {
      redirect: "manual",
      timeout: 15000,
    });
    assert.equal(missing.status, 404, missingPath);
  }
  for (const alias of aliases) {
    if (alias === origin) continue;
    for (const test of ["/", path + "?utm_source=domain_check"]) {
      const res = await fetch(alias + test, {
        redirect: "manual",
        timeout: 15000,
      });
      assert(
        [301, 308].includes(res.status),
        alias + test + " expected permanent redirect, received " + res.status
      );
      assert.equal(
        res.headers.get("location"),
        origin + test,
        "Wrong redirect for " + alias + test
      );
    }
  }
  console.log(
    "Live checks passed for",
    target,
    "with",
    pages.length,
    "sitemap entries"
  );
}
// An edge can still serve the previous HTML or JSON briefly after an upload.
async function verify() {
  if (!release) return check();
  console.log("Checking production build", expectedBuild);
  const deadline = Date.now() + 120000;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() + 10000 > deadline) throw error;
      console.warn(error.message.slice(0, 200), "Retrying in 10s");
      await new Promise((resolve) => setTimeout(resolve, 10000));
    }
  }
}
verify().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
