// Run after yarn build. Check what crawlers see before JavaScript executes.
const assert = require("assert").strict;
const checkLowPrice = require("./checkLowPrice");
const { readFileSync, existsSync } = require("fs");
const { routes } = require("../.next/prerender-manifest.json");
const { locales, defaultLocale, localPath, origin } = require("./site");
const checkTicket = require("./checkTicket");
const products = require("../public/market-index.json");
const { groupSeries } = require("../.next/planner-tests/src/series");
const { perPage, formatId } = require("../.next/planner-tests/src/world");
const models = require("../data/ar-models.json");
const {
  rankPageSize,
  restorePicks,
} = require("../.next/planner-tests/src/rankings");
const { furniture } = require("../data/.feed/display.json");
const regularUrls = new Map(
  Object.entries(furniture).flatMap(([key, shelf]) =>
    shelf.items.map((item) => [key + "/" + item.id, item.url])
  )
);
const {
  arrangeCatalog,
  pageSize,
  furnitureKind,
  roomStartingPrice,
  roomTypes,
  rooms,
} = require("../.next/planner-tests/src/furniture");
const markets = require("../data/markets.json");
const sections = require("../data/sections.json");
const { budgets } = require("./budgets");
const budgetByPath = new Map(budgets.map((b) => [b.path, b]));
const byPath = new Map(products.map((p) => ["/product/" + p.id, p]));
const ideas = require("../data/ideas.json");
const scenePaths = Object.keys(ideas).flatMap((scene) =>
  ["cn", ...Object.keys(markets)].map((key) => "/ideas/" + key + "/" + scene)
);
const { batch, classify, catalogPath, catalogPages } = require("./arCatalog");
const arPages = new Map(catalogPages(products, models).map((p) => [p.path, p]));
const crawled = new Map();
const furniturePaths = new Set(
  require("./furnitureCatalog")
    .furniturePages(products)
    .map(({ path }) => path)
);
const globalPaths = [
  ...scenePaths,
  ...furniturePaths,
  ...["cn", ...Object.keys(markets)].map((key) => "/alternatives/" + key),
  ...["cn", ...Object.keys(markets)].flatMap((key) =>
    ["value", "popular"].map((kind) => "/rankings/" + key + "/" + kind)
  ),
  "/",
  "/compare",
  "/ikea-ar",
  "/room-studio",
  ...arPages.keys(),
  ...budgetByPath.keys(),
  ...Object.keys(markets).map((m) => "/" + m),
  ...byPath.keys(),
  ...Object.keys(sections).map((key) => "/category/" + key),
];
const guides = [
  "/cn",
  ...Object.keys(require("../public/roomMap.json")).map(
    (room) => "/rooms/" + room
  ),
];
const pages = locales.flatMap((locale) =>
  [...globalPaths, ...(locale === defaultLocale ? guides : [])].map((path) => ({
    locale,
    path,
  }))
);
const paths = pages.map(({ locale, path }) => localPath(locale, path));
const read = (file) => readFileSync(file, "utf8");
const sitemap = read("public/sitemap.xml");
const urls = Array.from(
  sitemap.matchAll(/<loc>([^<]+)<\/loc>/g),
  (match) => match[1]
);
assert.deepEqual(urls.sort(), paths.map((path) => origin + path).sort());
assert(
  read("public/robots.txt").includes("Sitemap: " + origin + "/sitemap.xml")
);

const defaultMarkets = { "zh-CN": "cn", en: "us", ja: "jp", "de-DE": "de" };
function priceValue(markup, locale) {
  const amount = markup.replace(/<[^>]+>/g, "").replace(/[^\d.,]/g, "");
  return Number(
    locale === "de-DE"
      ? amount.replace(/\./g, "").replace(",", ".")
      : amount.replace(/,/g, "")
  );
}
// A Latin letter in an IKEA name such as ARÖD must not count as a claim
// of AR support. Japanese and Chinese copy can touch the abbreviation.
const arClaim = /(?<![\p{Script=Latin}0-9_])AR(?![\p{Script=Latin}0-9_])/u;
const titles = new Set();
const descriptions = new Set();
const studioLinks = new Set();
for (const { locale, path } of pages) {
  const route = "/" + locale + (path === "/" ? "" : path);
  const canonical = origin + localPath(locale, path);
  assert(routes[route], "Missing static route: " + route);
  const html = read(".next/server/pages" + route + ".html");
  checkLowPrice(localPath(locale, path), html);
  assert(
    html.includes('rel="preload" href="/fonts/figtree-latin-v6.woff2"'),
    route + " missing Figtree preload"
  );
  assert.equal(
    one(/<link rel="icon" type="image\/svg\+xml" sizes="any" href="([^"]+)"/g),
    "/favicon/furniradar.svg?v=2"
  );
  assert(html.includes('class="price-tag"'), route + " missing price tag");
  function one(pattern) {
    const matches = Array.from(html.matchAll(pattern));
    assert.equal(matches.length, 1, route + " expected one " + pattern);
    return matches[0][1];
  }
  assert.equal(one(/<html lang="([^"]+)"/g), locale);
  const alternates = Array.from(
    html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/gi),
    (m) => [m[1], m[2]]
  );
  const expectedAlternates = guides.includes(path)
    ? []
    : [...locales, "x-default"].map((l) => [
        l,
        origin + localPath(l === "x-default" ? defaultLocale : l, path),
      ]);
  assert.deepEqual(alternates.sort(), expectedAlternates.sort(), route);
  if (!guides.includes(path)) {
    const links = Array.from(
      html.matchAll(/<a lang="([^"]+)" hrefLang="[^"]+"[^>]+href="([^"]+)"/gi),
      (m) => [m[1], m[2]]
    );
    assert.deepEqual(
      links.sort(),
      locales.map((l) => [l, localPath(l, path)]).sort(),
      route + " language navigation"
    );
  }
  assert.equal(one(/<meta property="og:url" content="([^"]+)"/g), canonical);
  const picture = one(/<meta property="og:image" content="([^"]+)"/g);
  assert.equal(new URL(picture).protocol, "https:", route);
  assert.equal(
    one(/<meta property="og:image:secure_url" content="([^"]+)"/g),
    picture
  );
  assert.equal(one(/<meta name="twitter:image" content="([^"]+)"/g), picture);
  assert.equal(
    one(/<meta property="og:image:alt" content="([^"]+)"/g),
    one(/<meta name="twitter:image:alt" content="([^"]+)"/g)
  );
  const card = one(/<meta name="twitter:card" content="([^"]+)"/g);
  if (picture.startsWith(origin + "/social/")) {
    assert.equal(card, "summary_large_image");
    assert.equal(
      one(/<meta property="og:image:type" content="([^"]+)"/g),
      "image/jpeg"
    );
    assert.equal(
      one(/<meta property="og:image:width" content="([^"]+)"/g),
      "1200"
    );
    assert.equal(
      one(/<meta property="og:image:height" content="([^"]+)"/g),
      "630"
    );
    assert(
      existsSync("public" + new URL(picture).pathname),
      route + " missing share image " + picture
    );
  } else {
    assert.equal(card, "summary");
    assert(path.startsWith("/product/"), route + " has no branded card");
    if (picture.startsWith(origin + "/"))
      assert(existsSync("public" + new URL(picture).pathname), route);
  }
  assert(!html.includes('name="robots" content="noindex'), route);
  if (locale === "en" || locale === "de-DE") {
    assert(!/[\u4e00-\u9fff]/.test(one(/<title>([^<]+)<\/title>/g)), route);
  }
  one(/<h1\b/g);
  const title = one(/<title>([^<]+)<\/title>/g);
  const description = one(/<meta name="description" content="([^"]+)"/g);
  titles.add(title);
  descriptions.add(description);
  assert.equal(one(/<link rel="canonical" href="([^"]+)"/g), canonical);
  const schema = JSON.parse(
    one(/<script type="application\/ld\+json">([^<]+)<\/script>/g)
  );
  if (schema["@type"] === "WebSite" || schema["@type"] === "CollectionPage") {
    assert.equal(schema.url, canonical);
    assert.equal(schema.inLanguage, locale);
  }
  const product = byPath.get(path);
  const arLink = 'href="' + localPath(locale, "/ikea-ar") + '"';
  if (product) {
    const header = one(/<header class="world-header">([\s\S]+?)<\/header>/g);
    assert(header.includes(arLink), route + " missing AR navigation");
    assert.equal(schema["@type"], "Product");
    assert.match(schema.sku, /^\d{8}$/, route);
    assert.equal(schema.sku, product.id.replace(/^s/, ""));
    assert(!title.includes("s" + formatId(product.id)), route);
    const pageProps = JSON.parse(
      one(/<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/g)
    ).props.pageProps;
    const primary =
      pageProps.sources.find((s) => s.key === defaultMarkets[locale]) ||
      pageProps.sources[0];
    for (const row of pageProps.sources) {
      if (!row.studio) continue;
      const offer = product.offers.find((o) => o.key === row.key);
      assert(
        offer && !offer.member && !offer.expires && product.render,
        route + " unplannable offer"
      );
      const target = new URL(row.studio, origin);
      assert.equal(target.origin, origin);
      assert.equal(target.pathname, "/room-studio");
      assert.equal(target.searchParams.get("market"), row.key);
      assert.equal(target.searchParams.get("item"), product.id);
      assert.match(
        target.searchParams.get("intent"),
        /^(lounge|bedroom|work|storage|dining)$/
      );
      assert.deepEqual(
        [...target.searchParams.keys()],
        ["market", "intent", "item"]
      );
      studioLinks.add(row.studio);
    }
    assert.equal(
      html.includes("ar-trigger studio-start"),
      !!primary.studio,
      route
    );
    if (primary.studio)
      assert(
        html.includes(
          'href="' +
            localPath(locale, primary.studio).replace(/&/g, "&amp;") +
            '"'
        ),
        route + " wrong first offer for studio"
      );

    for (const [key, axis] of Object.entries({
      width: "w",
      depth: "d",
      height: "h",
    })) {
      if (product.size) {
        assert.equal(schema[key]?.["@type"], "QuantitativeValue", route);
        assert.equal(schema[key].unitCode, "CMT", route);
        assert.equal(schema[key].value, product.size[axis], route + " " + key);
      } else {
        assert.equal(schema[key], undefined, route + " unverified " + key);
      }
    }
    if (product.size) {
      const size =
        ["w", "d", "h"]
          .map((axis) => product.size[axis].toLocaleString(locale))
          .join(" × ") + " cm";
      assert(
        description.includes(size) && schema.description.includes(size),
        route
      );
    }
    if (product.size && models[product.id]) {
      assert(title.includes(formatId(product.id)), route);
      assert.match(title, arClaim, route);
      assert.match(description, arClaim, route);
      const note = one(/(<p [^>]*data-ar-preview="[^"]+"[^>]*>[\s\S]*?<\/p>)/g);
      assert(note.includes('data-ar-preview="model"'), route);
      assert(note.includes(arLink), route + " missing AR guide link");
    } else {
      assert(!html.includes("data-ar-preview="), route);
      assert.doesNotMatch(description, arClaim, route);
    }
    assert.equal(schema.offers.length, product.offers.length);
    for (const [i, offer] of product.offers.entries()) {
      const entry = schema.offers[i];
      assert.equal(
        entry.priceCurrency,
        offer.key === "cn" ? "CNY" : markets[offer.key].currency
      );
      assert.equal(entry.price, offer.price);
      const link = html.indexOf('href="' + entry.url + '"');
      assert(link >= 0, route + " missing offer link");
      checkTicket(
        html.slice(link, html.indexOf("</a>", link)),
        offer,
        route + " " + offer.key
      );
      assert(
        (offer.family
          ? entry.url === regularUrls.get(offer.key + "/" + product.id)
          : offer.key === "cn"
          ? entry.url === "https://www.ikea.cn/cn/zh/p/" + product.id + "/"
          : entry.url.endsWith("-" + product.id + "/")) &&
          html.includes('href="' + entry.url + '"'),
        route + " incorrect official link for " + offer.key
      );
    }
    continue;
  }
  if (path.startsWith("/furniture/")) {
    const [, , market, room = "all"] = path.split("/");
    assert.equal(schema["@type"], "CollectionPage", route);
    assert.equal(schema.mainEntity["@type"], "ItemList", route);
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    const types = roomTypes(room);
    const local = arrangeCatalog(products, market).filter((p) =>
      types.includes(furnitureKind(p, market))
    );
    assert.equal(pageProps.room, room);
    if (room !== "all") {
      const starting = roomStartingPrice(local, market, room);
      if (starting) {
        assert(
          html.includes(
            'href="' +
              localPath(locale, "/product/" + starting.product.id) +
              "?market=" +
              market +
              '"'
          ),
          route + " missing starting price product"
        );
      }
      assert.equal(schema.breadcrumb["@type"], "BreadcrumbList", route);
      assert.equal(schema.breadcrumb.itemListElement[1].item, canonical, route);
      assert.equal(
        schema.breadcrumb.itemListElement[0].item,
        origin + localPath(locale, "/furniture/" + market),
        route
      );
    }
    assert.equal(pageProps.market, market);
    assert(local.length, route + " empty catalog");
    const groups = groupSeries(local, market);
    assert.equal(pageProps.summary.count, local.length, route);
    assert.equal(
      pageProps.summary.count3D,
      local.filter((p) => p.size && models[p.id]).length,
      route
    );
    assert.equal(pageProps.summary.series, groups.length, route);
    // Check all products, including those reachable only after filtering.
    const slice = require("../public/browse/" + market + ".json");
    const ordered = arrangeCatalog(slice, market).filter((p) =>
      types.includes(furnitureKind(p, market))
    );
    assert.deepEqual(
      ordered.map((p) => p.id),
      local.map((p) => p.id),
      route
    );
    assert.deepEqual(
      pageProps.initial,
      groupSeries(ordered, market).slice(0, pageSize),
      route
    );
    assert(
      !pageProps.items &&
        pageProps.initial
          .flat()
          .every((p) => p.offers.length === 1 && p.offers[0].key === market),
      route + " mixed or excessive market data"
    );
    const covers = groups.slice(0, pageSize).map((group) => group[0]);
    assert.deepEqual(
      schema.mainEntity.itemListElement.map((i) => i.url),
      covers.map((p) => {
        const link = localPath(locale, "/product/" + p.id);
        assert(
          html.includes('href="' + link + "?market=" + market + '"'),
          route + " missing regional product link"
        );
        return origin + link;
      }),
      route
    );
    assert.equal(
      (html.match(/class="product-card"/g) || []).length,
      covers.length,
      route
    );
    function checkLink(target) {
      assert(
        html.includes('href="' + localPath(locale, target) + '"'),
        route + " missing link to " + target
      );
    }
    for (const other of rooms) {
      const target = "/furniture/" + market + "/" + other;
      if (!furniturePaths.has(target)) continue;
      assert(
        html.includes('src="/furniture/' + other + '.webp"'),
        route + " missing room " + other
      );
      checkLink(other === room ? "/furniture/" + market : target);
    }
    for (const other of ["cn", ...Object.keys(markets)]) {
      if (other === market) continue;
      const target = "/furniture/" + other;
      const nested = target + "/" + room;
      checkLink(furniturePaths.has(nested) ? nested : target);
    }
    assert(
      !html.includes('class="flag-label"'),
      route + " unnecessary currency flag"
    );
  }
  if (path === "/room-studio") {
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    assert.equal(pageProps.market, defaultMarkets[locale], route);
    assert(
      pageProps.items.every(
        (p) => p.offers.length === 1 && p.offers[0].key === pageProps.market
      ),
      route
    );
    assert(
      pageProps.decor.every(
        (p) => p.local.length === 1 && p.local[0].market === pageProps.market
      ),
      route
    );
    assert.equal(schema["@type"], "WebApplication");
    assert.equal(schema.url, canonical);
    assert.equal(schema.inLanguage, locale);
    assert(html.includes("/studio/pieces/"), route + " missing example");
    continue;
  }
  if (path === "/ikea-ar" || arPages.has(path)) {
    const directory = arPages.get(path);
    const { market, type, page } = directory || {
      market: defaultMarkets[locale],
      type: "all",
      page: 1,
    };
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    assert(
      !pageProps.items && pageProps.cards.length <= batch,
      route + " embeds off-page items"
    );
    assert(
      Buffer.byteLength(JSON.stringify(pageProps.cards)) <= 10000,
      route + " AR card data budget"
    );
    assert.equal(pageProps.summary.market, market);
    assert.equal(pageProps.summary.page, page);
    assert.equal(pageProps.summary.selected, type);
    const key = [locale, market, type].join("/");
    if (!crawled.has(key)) crawled.set(key, new Set());
    const linked = crawled.get(key);
    const local = products.filter(
      (p) =>
        p.size &&
        models[p.id] &&
        (type === "all" || classify(p) === type) &&
        p.offers.some((o) => o.key === market)
    );
    const cards = Array.from(
      html.matchAll(
        /<article\b[^>]*class="ar-finder-card\b[^"]*"[^>]*>([\s\S]*?)<\/article>/g
      ),
      (m) => m[1]
    );
    assert.equal(pageProps.summary.total, local.length);
    assert.equal(pageProps.cards.length, cards.length);
    assert(local.length, route + " empty AR market");
    assert.equal(
      cards.length,
      Math.min(batch, local.length - (page - 1) * batch),
      route
    );
    const connects = (path) =>
      assert(
        html.includes('href="' + localPath(locale, path) + '"'),
        route + " missing link to " + path
      );
    if (!directory) {
      for (const region of ["cn", ...Object.keys(markets)])
        connects(catalogPath(region));
    }
    for (let n = 1; n <= Math.ceil(local.length / batch); n++)
      connects(catalogPath(market, type, n));
    if (type === "all") {
      assert(local.every(classify), route + " uncategorized model");
      for (const group of new Set(local.map(classify)))
        connects(catalogPath(market, group));
    }
    assert.match(title, arClaim, route);
    assert.equal(schema.mainEntity["@type"], "ItemList", route);
    const list = schema.mainEntity.itemListElement;
    assert.equal(list.length, cards.length, route);
    assert.equal(new Set(list.map((row) => row.url)).size, list.length, route);
    for (const [i, row] of list.entries()) {
      const p = local.find(
        (item) => origin + localPath(locale, "/product/" + item.id) === row.url
      );
      assert(p, route + " nonlocal or unmeasured product " + row.url);
      assert.equal(
        pageProps.cards[i][0],
        p.id,
        route + " mismatched initial product"
      );
      // Every page has the expected length. Reject overlaps so no SKU is skipped.
      if (directory) {
        assert(!linked.has(p.id), route + " repeated AR product " + row.url);
        linked.add(p.id);
      }
      assert.equal(row["@type"], "ListItem", route);
      assert.equal(row.position, i + 1, route);
      assert(row.name.includes(p.name), row.url);
      const href = localPath(locale, "/product/" + p.id) + "?market=" + market;
      assert(
        cards[i].includes('href="' + href + '"'),
        route + " missing " + href
      );
      const quote = p.offers.find((o) => o.key === market);
      const tag = checkTicket(cards[i], quote, route + " " + p.id);
      const symbol = market === "cn" ? "¥" : markets[market].symbol;
      assert(tag[1].includes(symbol), row.url + " wrong currency");
      assert.equal(
        priceValue(tag[1], locale),
        p.offers.find((o) => o.key === market).price,
        row.url
      );
    }
  }
  if (path.startsWith("/rankings/")) {
    const [, , market, kind] = path.split("/");
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    assert.equal(pageProps.kind, kind);
    assert.equal(pageProps.market, market);
    assert.equal(schema.mainEntity["@type"], "ItemList");
    let rows = pageProps.rows.length ? pageProps.rows : pageProps.fallback;
    if (kind === "popular" && pageProps.order.length) {
      assert.equal(
        rows.length,
        Math.min(pageProps.order.length, rankPageSize),
        route + " ranking seed"
      );
      const full = restorePicks(
        require("../public/browse/" + market + ".json"),
        market,
        pageProps.order
      );
      assert.equal(full.length, pageProps.order.length);
      const summary = (r) => [
        r.product.id,
        r.product.name,
        r.product.cnName,
        r.product.category,
        r.description,
        r.signal,
        r.product.offers,
      ];
      assert.deepEqual(
        full.slice(0, rankPageSize).map(summary),
        rows.map(summary),
        route + " first ranking page"
      );
      assert.deepEqual(
        pageProps.categories,
        Array.from(new Set(full.map((r) => r.product.category)))
      );
      rows = full;
    }
    assert(rows?.length, route + " empty ranking");
    const ids = new Set();
    const units = rows.filter((r) => r.basis && r.basis !== "pack");
    const initial = (units.length ? units : rows).slice(0, 12);
    for (const row of rows) {
      const { product } = row.entry || row;
      assert(!ids.has(product.id), route + " duplicate " + product.id);
      ids.add(product.id);
      assert.deepEqual(
        product.offers.map((o) => o.key),
        [market],
        route
      );
      if (kind === "value") {
        assert(row.price < row.otherPrice);
        assert.equal(row.other.product.offers[0].key, market);
      } else if (row.signal) {
        assert(market === "cn" ? row.signal.rank > 0 : row.signal.reviews > 0);
      }
    }
    assert.deepEqual(
      schema.mainEntity.itemListElement.map((r) => r.url),
      initial.map((r) => {
        const href = localPath(locale, "/product/" + (r.entry || r).product.id);
        assert(
          html.includes('href="' + href + "?market=" + market + '"'),
          route
        );
        return origin + href;
      }),
      route
    );
  }
  if (path.startsWith("/alternatives/")) {
    const key = path.split("/").pop();
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    const offer = (id) =>
      byPath.get("/product/" + id).offers.find((o) => o.key === key);
    const pairs = products
      .filter((p) => offer(p.id)?.alternatives)
      .map((p) => {
        const lower = offer(p.id).alternatives[0];
        return {
          id: p.id,
          lower,
          difference:
            Math.round(offer(p.id).price * 100) -
            Math.round(offer(lower).price * 100),
        };
      })
      .sort((a, b) => b.difference - a.difference);
    assert.equal(pageProps.market, key);
    for (const { product } of Object.values(pageProps.entries)) {
      assert.deepEqual(
        product.offers.map((o) => o.key),
        [key],
        route + " nonlocal comparison"
      );
      assert.equal(product.offers[0].price, offer(product.id).price);
      assert.equal(product.offers[0].lowPrice, offer(product.id).lowPrice);
    }
    assert.deepEqual(pageProps.pairs, pairs);
    assert(pairs.length);
    assert.equal((html.match(/class="pair"/g) || []).length, pairs.length);
    assert.equal(schema.mainEntity["@type"], "ItemList");
    assert.deepEqual(
      schema.mainEntity.itemListElement.map((item) => item.url),
      pairs.map((pair) => origin + localPath(locale, "/product/" + pair.id))
    );
    for (const { id, lower } of pairs) {
      for (const item of [id, lower]) {
        assert(
          html.includes(
            'href="' +
              localPath(locale, "/product/" + item) +
              "?market=" +
              key +
              '"'
          ),
          route + " link " + item
        );
      }
    }
  }
  if (path.startsWith("/ideas/")) {
    const [, , key, scene] = path.split("/");
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    const plan = ideas[scene][key];
    assert.equal(new Set(plan.ids).size, plan.ids.length, route);
    const available = plan.ids
      .map((id) => byPath.get("/product/" + id))
      .filter((p) => p?.offers.some((o) => o.key === key));
    assert(available.length, route + " empty idea");
    assert.deepEqual(pageProps.products, available, route);
    assert.equal(
      (html.match(/class="pick-item"/g) || []).length,
      available.length
    );
    assert(html.includes('class="spending-track"'));
    for (const entry of available) {
      for (const item of pageProps.options[entry.id]) {
        assert(item.offers.some((o) => o.key === key));
        assert(pageProps.descriptions[item.id]);
      }
    }
    assert.equal(schema.mainEntity["@type"], "ItemList");
    let cents = 0;
    const itemUrls = available.map((p) => {
      const link = localPath(locale, "/product/" + p.id);
      assert(html.includes('href="' + link + "?market=" + key + '"'), route);
      cents += Math.round(p.offers.find((o) => o.key === key).price * 100);
      return origin + link;
    });
    assert.deepEqual(
      schema.mainEntity.itemListElement.map((item) => item.url),
      itemUrls,
      route
    );
    const total = one(
      /<section class="set-bar">.*?<strong class="price-tag">([\s\S]*?)<\/strong>/g
    );
    assert.equal(
      priceValue(total, locale),
      cents / 100,
      route + " incorrect total"
    );
    assert.equal(
      html.includes('class="idea-warning"'),
      available.length < plan.ids.length || cents > plan.budget * 100,
      route
    );
  }
  const budget = budgetByPath.get(path);
  if (budget || path === "/" || markets[path.slice(1)]) {
    const key = budget
      ? budget.market
      : path === "/"
      ? defaultMarkets[locale]
      : path.slice(1);
    const regional = products.filter(
      (p) =>
        p.offers.some(
          (o) => o.key === key && (budget ? o.price <= budget.max : !o.family)
        ) &&
        (!budget ||
          budget.department === "all" ||
          p.category === sections[budget.department])
    );
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    const header = one(/<header class="world-header">([\s\S]+?)<\/header>/g);
    assert(header.includes(arLink), route + " missing AR navigation");
    assert(!header.includes('href="' + localPath(locale, "/compare") + '"'));
    assert(
      header.includes('href="' + localPath(locale, "/furniture/" + key) + '"'),
      route + " missing furniture navigation"
    );
    for (const kind of ["value", "popular"]) {
      const href = localPath(locale, "/rankings/" + key + "/" + kind);
      assert(
        header.includes('href="' + href + '"'),
        route + " missing " + href
      );
    }
    assert.equal(pageProps.total, regional.length);
    assert(pageProps.initial.length, route + " empty collection");
    if (budget) {
      assert.deepEqual(pageProps.budget, budget);
      assert.equal(schema.mainEntity["@type"], "ItemList");
      assert.deepEqual(
        schema.mainEntity.itemListElement.map((item) => item.url),
        pageProps.initial.map(
          (p) => origin + localPath(locale, "/product/" + p.id)
        ),
        route + " structured list"
      );
    }
    assert(
      html.includes('href="' + localPath(locale, "/alternatives/" + key) + '"'),
      route + " missing price comparisons"
    );
    for (const scene of Object.keys(ideas)) {
      const link = localPath(locale, "/ideas/" + key + "/" + scene);
      assert(
        html.includes('href="' + link + '"'),
        route + " missing link to " + link
      );
    }
    for (const b of budgets.filter((b) => b.market === key)) {
      assert(
        html.includes('href="' + localPath(locale, b.path) + '"'),
        route + " missing link to " + b.path
      );
    }
    const groups = groupSeries(regional, key).slice(0, perPage);
    assert(html.includes('class="discovery-banner"'), route + " banner");
    assert(html.includes('class="budget-choices"'), route + " price filters");
    assert.deepEqual(
      pageProps.initial,
      groups.map(([cover]) => cover),
      route
    );
    assert.deepEqual(
      pageProps.variants,
      groups.flatMap((g) => g.slice(1)),
      route
    );
    assert.equal(
      (html.match(/class="product-card"/g) || []).length,
      groups.length,
      route
    );
    assert.equal(
      (html.match(/class="series-options"/g) || []).length,
      groups.filter((group) => group.length > 1).length,
      route + " variant pickers"
    );
    assert(!html.includes('class="flag-label"'), route + " redundant flag");
    for (const p of pageProps.initial) {
      assert(
        html.includes(
          'href="' +
            localPath(locale, "/product/" + p.id) +
            "?market=" +
            key +
            '"'
        ),
        route + " lost selected market"
      );
    }
  }
  if (guides.includes(path)) {
    const { pageProps } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    assert(pageProps.products.length, "Empty China listing " + route);
    if (path === "/cn") {
      assert.equal(pageProps.products.filter((p) => p.original).length, 156);
      assert.equal(
        pageProps.products.filter((p) => p.verified).length,
        require("../data/.feed/display.json").china.verified
      );
    }
  }
  const isRoom = path.startsWith("/rooms/");
  assert.equal(
    schema["@type"],
    path === "/" ? "WebSite" : isRoom ? "BreadcrumbList" : "CollectionPage"
  );
  if (path.startsWith("/category/")) {
    const name = sections[path.split("/").pop()];
    const items = products.filter((p) => p.category === name);
    assert(items.length);
    const market = defaultMarkets[locale];
    const regional = items.filter((p) =>
      p.offers.some((o) => o.key === market)
    );
    const series = new Set(
      regional.map((p) => JSON.stringify([p.label, p.name]))
    );
    const { pageProps: directory } = JSON.parse(
      read(".next/server/pages" + route + ".json")
    );
    assert.equal(directory.market, market);
    const cards = directory.groups.flatMap((g) => g.items);
    assert.equal(cards.length, items.length);
    assert.equal(cards.filter((p) => p.offers.length).length, regional.length);
    for (const p of cards) {
      const selected = byPath
        .get("/product/" + p.id)
        .offers.find((o) => o.key === market);
      assert.deepEqual(
        p.offers.map((o) => o.key),
        selected ? [market] : []
      );
      if (!selected) assert.equal(p.image, "");
      else {
        assert.equal(p.offers[0].price, selected.price);
        assert.equal(!!p.offers[0].lower, !!selected.lower);
        assert.equal(!!p.offers[0].lowPrice, !!selected.lowPrice);
      }
    }
    // Every article remains linked once, including the collapsed index.
    const hrefs = Array.from(
      html.matchAll(/<a [^>]*href="([^"]*\/product\/[^"]+)"/g),
      (m) => m[1]
    );
    const expected = items.map(
      (p) =>
        localPath(locale, "/product/" + p.id) +
        (regional.includes(p) ? "?market=" + market : "")
    );
    assert.deepEqual(hrefs.sort(), expected.sort(), route + " item links");
    assert.equal(
      (html.match(/class="directory-line"/g) || []).length,
      regional.length + (html.match(/class="directory-family"/g) || []).length,
      route
    );
    assert.equal(
      (html.match(/<li>/g) || []).length,
      series.size,
      route + " series"
    );
    assert.equal(
      (html.match(/class="directory-thumb"/g) || []).length,
      (html.match(/class="directory-line"/g) || []).length,
      route + " thumbnails"
    );
    continue;
  }
  const expected = guides.includes(path)
    ? guides
    : [
        "/",
        "/compare",
        ...(locale === defaultLocale ? ["/cn"] : []),
        ...(path === "/compare"
          ? []
          : Object.keys(markets).map((m) => "/" + m)),
      ];
  for (const destination of expected) {
    assert(
      html.includes('href="' + localPath(locale, destination) + '"'),
      route + " missing link to " + destination
    );
  }
}
for (const locale of locales) {
  const saved = read(".next/server/pages/" + locale + "/saved.html");
  assert(saved.includes('name="robots" content="noindex,follow"'));
  assert(!saved.includes('rel="alternate"'));
}
assert.equal(titles.size, paths.length, "Duplicate titles");
assert.equal(descriptions.size, paths.length, "Duplicate descriptions");
console.log(
  "Verified",
  studioLinks.size,
  "market-specific product links to the room planner"
);
console.log("SEO checks passed for " + paths.length + " static pages");
