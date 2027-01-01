// Exercise the built bootstrap and the compiled event helpers entirely offline.
const assert = require("assert").strict;
const vm = require("vm");
const html = require("fs").readFileSync(
  ".next/server/pages/zh-CN.html",
  "utf8"
);
const localScript = html.match(
  /<script id="local-filters"[^>]*>([^<]+)<\/script>/
);
assert(
  localScript &&
    html.indexOf(localScript[0]) < html.indexOf('id="site-analytics"')
);
const migrate = new vm.Script(localScript[1]);
const {
  localQuery,
  readLocal,
} = require("../.next/planner-tests/src/localFilters");
const { productHref } = require("../.next/planner-tests/src/fit");
const scripts = [
  ...html.matchAll(/<script id="site-analytics"[^>]*>([^<]+)<\/script>/g),
];
assert.equal(scripts.length, 1);
const bootstrap = new vm.Script(scripts[0][1]);
const origin = "https://furniradar.com";
const measurement = "G-608XD1X6ET";
process.env.NEXT_PUBLIC_SITE_URL = origin;
process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS = measurement;
const ga = require("../.next/planner-tests/src/utils/ga");
const storage = new Map();
function load(url, webdriver = false) {
  const tags = [];
  const listeners = {};
  const win = {
    location: new URL(url, origin),
    addEventListener: (name, callback) => {
      listeners[name] = callback;
    },
  };
  const doc = {
    documentElement: { lang: "zh-CN", dataset: {} },
    title: "宜家",
    referrer: "https://example.org/posts?q=private#private",
    createElement: () => ({}),
    head: { appendChild: (tag) => tags.push(tag.src) },
  };
  migrate.runInNewContext({
    window: win,
    location: win.location,
    URL,
    URLSearchParams,
    crypto: require("crypto").webcrypto,
    history: {
      replaceState: (_state, _, href) => {
        win.location.href = href;
      },
    },
  });
  bootstrap.runInNewContext({
    location: win.location,
    URLSearchParams,
    window: win,
    document: doc,
    navigator: { webdriver },
    localStorage: {
      getItem: (key) => storage.get(key),
      setItem: (k, v) => storage.set(k, v),
    },
  });
  global.window = win;
  global.document = doc;
  return { tags, win, doc, listeners };
}
const tag = "https://www.googletagmanager.com/gtag/js?id=" + measurement;
assert.equal(load("https://preview.example/").tags.length, 0);
assert.equal(load("/", true).tags.length, 0);
assert.equal(load("/?analytics=off").tags.length, 0);
assert.equal(storage.get(ga.pauseKey), "1");
const paused = load("/product/00144937");
assert.equal(paused.doc.documentElement.dataset.analytics, "paused");
assert.equal(paused.tags.length, 0);
storage.clear();
const invalid = load("/?utm_source=user%40example.org&utm_medium=social");
assert.equal(invalid.win.dataLayer[1][2].campaign_source, undefined);
const { win, tags, listeners } = load(
  "/?q=private&utm_source=WeChat&utm_medium=social&utm_campaign=desk_01&picks=private&budget=private"
);
assert.deepEqual(tags, [tag]);
assert(!win.location.href.includes("private"));
assert.match(win.location.searchParams.get("fr"), /^\d+-\d+-\d+$/);
assert.equal(
  readLocal({ fr: win.location.searchParams.get("fr") }).q,
  "private"
);
const input = {
  q: "sofa & chair",
  w: "55.5",
  d: "80",
  h: "72",
  max: "240",
  picks: "-00144937",
  budget: "209",
};
const query = localQuery({ market: "cn", sort: "low", ...input });
assert.deepEqual(Object.keys(query), ["market", "sort", "fr"]);
assert.deepEqual(readLocal(query), { ...query, ...input });
assert.equal(readLocal({ fr: "unknown" }).q, undefined);
const link = new URL(productHref("00576318", "gb", { w: 40 }), origin);
assert.deepEqual([...link.searchParams.keys()], ["market", "fr"]);
assert.equal(readLocal({ fr: link.searchParams.get("fr") }).w, "40");
const config = win.dataLayer[1][2];
assert.equal(config.send_page_view, false);
assert.equal(config.page_location, origin + "/");
assert.equal(config.campaign_source, "wechat");
assert.equal(config.campaign_medium, "social");
assert.equal(config.campaign_name, "desk_01");
ga.pageview();
win.location.search = "?q=private&market=cn&max=private";
ga.pageview();
win.location.href = origin + "/de-DE/product/00144937?market=cn#price-watch";
ga.pageview();
ga.itemEvent(
  "view_item",
  { id: "00144937", name: "GLIMMA" },
  { key: "cn", price: 9.99 }
);
ga.event("set_price_alert", { item_id: "00144937", market: "cn" });
listeners.storage({ key: ga.pauseKey, newValue: "1" });
ga.event("ikea_offer_click");
const events = win.dataLayer.slice(2);
assert.deepEqual(
  Array.from(events, (e) => e[1]),
  ["page_view", "page_view", "view_item", "set_price_alert"]
);
assert.equal(events[0][2].page_referrer, "https://example.org/posts");
assert.equal(events[1][2].page_referrer, origin + "/");
assert.equal(events[2][2].content_group, "product");
assert.equal(events[2][2].currency, "CNY");
assert.equal(events[2][2].items[0].item_id, "00144937");
assert.equal(events[2][2].items[0].price, 9.99);
assert(!JSON.stringify(win.dataLayer).includes("private"));
const old = load("/product/00144937?market=gb&w=77#ar").win;
assert.equal(old.location.hash, "#ar");
assert.equal(old.location.searchParams.get("market"), "gb");
assert(!old.location.searchParams.has("w"));
const shared = load(
  "/ideas/cn/desk#plan:budget=250&picks=00144937&q=private"
).win;
assert.equal(shared.location.hash, "");
assert.equal(shared.incomingFilters[1], "budget=250&picks=00144937");
assert(!JSON.stringify(shared.dataLayer).includes("budget="));
const furniture = load(
  "/ja/furniture/jp/bedroom?q=private&max=765432&w=141&kind=bed"
).win;
ga.pageview();
ga.furnitureFilter("jp", "fit", {
  room: "bedroom",
  kind: "bed",
  sort: "ascending",
  preview: true,
  max: 765432,
  space: { w: 141 },
  q: "private",
});
const filterEvent = furniture.dataLayer.at(-1);
assert.equal(filterEvent[1], "furniture_filter");
assert.deepEqual(filterEvent[2], {
  market: "jp",
  method: "fit",
  room: "bedroom",
  category: "bed",
  signal: "all",
  sort_order: "ascending",
  preview: true,
  content_group: "furniture",
  page_location: origin + "/ja/furniture/jp/bedroom",
  site_language: "zh-CN",
});
furniture.location.href = origin + "/product/00488821?market=cn&fr=private";
ga.event("plan_with_item", { item_id: "00488821", market: "cn" });
const starter = furniture.dataLayer.at(-1);
assert.equal(starter[1], "plan_with_item");
assert.equal(starter[2].content_group, "product");
assert.equal(starter[2].page_location, origin + "/product/00488821");
assert(!/private|765432|[?&]fr=/.test(JSON.stringify(furniture.dataLayer)));
console.log(
  "GA4 checks passed: traffic exclusions, campaign fields, page deduplication, privacy and local prices"
);

// Keep browser-side counters separate from GA4. Test the outgoing payload
// without sending requests or recording samples against the production site.
const requests = [];
const current = load("/rankings/cn/popular?query=private");
current.win.fetch = async (url, options) => requests.push({ url, ...options });
Object.defineProperty(global, "navigator", { value: {}, configurable: true });
global.localStorage = {
  getItem: (key) => storage.get(key),
  setItem: (k, v) => storage.set(k, v),
};
const item = { id: "00144937", name: "GLIMMA" };
const offer = { key: "cn", price: 9.99 };
for (const action of [
  "select_item",
  "view_item",
  "view_item",
  "add_to_wishlist",
  "ikea_offer_click",
])
  ga.itemEvent(action, item, offer);
assert.deepEqual(
  requests.map((r) => JSON.parse(r.body)),
  ["view", "save", "click"].map((action) => ({ id: item.id, action }))
);
assert(
  requests.every(
    (r) =>
      r.url === "/api/popular/cn" &&
      r.credentials === "omit" &&
      r.referrerPolicy === "no-referrer" &&
      r.method === "POST"
  )
);
assert(!JSON.stringify(requests).includes("private"));
ga.itemEvent("view_item", item, { ...offer, key: "us" });
assert.equal(requests[3].url, "/api/popular/us");
for (const field of ["webdriver", "doNotTrack", "globalPrivacyControl"]) {
  navigator[field] = "1";
  ga.itemEvent("view_item", item, { ...offer, key: "jp" });
  delete navigator[field];
}
current.listeners.storage({ key: ga.pauseKey, newValue: "1" });
ga.itemEvent("view_item", item, { ...offer, key: "jp" });
assert.equal(requests.length, 4);
console.log(
  "Checked regional activity counts, deduplication and privacy controls"
);
