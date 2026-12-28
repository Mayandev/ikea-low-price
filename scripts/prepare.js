const fs = require("fs");
const path = require("path");
const { buildMatches } = require("./alternatives");
const crypto = require("crypto");
const { trend, priceUnit, recentAddition } = require("./priceHistory");
const classifyChina = require("./chinaCategories");
const classify = require("./categories");
const { locales, origin, localPath } = require("./site");
const root = path.resolve(__dirname, "..");
const rooms = require("../public/roomMap.json");
const markets = require("../data/markets.json");
const { budgets } = require("./budgets");
const ideas = require("../data/ideas.json");
const picks = require("../data/featured.json");

function prepare() {
  const { entries, date, exchange, history } = JSON.parse(
    fs.readFileSync(path.join(root, "data/global.json"), "utf8")
  );
  const groups = new Map();
  // Interleave markets so the global list does not start with a single region.
  for (
    let i = 0;
    i < Math.max(...Object.values(entries).map((rows) => rows.length));
    i++
  ) {
    for (const [key, rows] of Object.entries(entries)) {
      const r = rows[i];
      if (!r) continue;
      if (!groups.has(r.id)) groups.set(r.id, {});
      groups.get(r.id)[key] = r;
    }
  }
  const china = JSON.parse(
    fs.readFileSync(path.join(root, "public/data.json"))
  );
  const cnHistory = JSON.parse(
    fs.readFileSync(path.join(root, "data/cn-history.json"))
  );
  const started = { cn: china.date };
  for (const rows of Object.values(cnHistory)) {
    if (rows[0][0] < started.cn) started.cn = rows[0][0];
  }
  for (const [code, rows] of Object.entries(history)) {
    const market = code.split("/")[0];
    const day = rows[0][0];
    if (!started[market] || day < started[market]) started[market] = day;
  }
  for (const item of china.products) {
    if (!item.verified) continue;
    if (!groups.has(item.id)) groups.set(item.id, {});
    groups.get(item.id).cn = item;
  }
  const chinaPicks = [
    "00488821",
    "90358491",
    "10453883",
    "60246198",
    "80576319",
    "10326178",
    "50470989",
    "30619934",
    "10483880",
    "00162380",
  ];
  const order = [
    ...new Set([
      ...chinaPicks.filter((id) => groups.get(id)?.cn),
      ...picks.filter((id) => groups.has(id)),
      ...groups.keys(),
    ]),
  ];
  const products = order.map((id) => {
    const rows = groups.get(id);
    const international = rows.us || rows.gb || rows.jp || rows.au || rows.de;
    const primary = international || rows.cn;
    const offers = Object.entries(rows)
      .map(([key, r]) => {
        if (key === "cn") {
          return {
            key,
            price: r.price,
            cny: r.price,
            unit: r.unit,
            ...trend(cnHistory[id]),
            ...recentAddition(cnHistory[id], started.cn, china.date),
            ...(r.expires && { expires: r.expires, member: r.member }),
          };
        }
        return {
          key,
          price: r.price,
          unit: priceUnit(r.displayPrice),
          ...trend(history[key + "/" + id]),
          ...recentAddition(history[key + "/" + id], started[key], date),
          cny:
            Math.round(
              (100 * r.price * exchange.rates.CNY) / exchange.rates[r.currency]
            ) / 100,
        };
      })
      .sort((a, b) => a.cny - b.cny);
    const local = rows.cn && "/featured/cn/" + rows.cn.image.split("/").pop();
    const image = fs.existsSync(path.join(root, "public/featured", id + ".jpg"))
      ? "/featured/" + id + ".jpg"
      : local && fs.existsSync(path.join(root, "public", local))
      ? local
      : primary.image.replace("?f=xxs", "?f=xs");
    return {
      id,
      name: primary.name.replace(/\s*[\u4e00-\u9fff].*$/, ""),
      ...(rows.cn && {
        cnName: rows.cn.name,
        cnDescription: rows.cn.description,
      }),
      image,
      type:
        !international || primary === rows.de
          ? ""
          : primary.description.split(",")[0],
      deType: rows.de ? rows.de.description.split(",")[0] : "",
      ...(international
        ? classify(primary.description)
        : classifyChina(primary.description)),
      offers,
    };
  });
  const matches = buildMatches(
    products,
    (p, key) => groups.get(p.id)[key].description
  );
  for (const product of products) {
    for (const offer of product.offers) {
      const lower = matches.get(offer.key + "/" + product.id);
      if (lower) offer.alternatives = lower.map(({ product }) => product.id);
    }
  }
  const list = JSON.stringify(products);
  const version = crypto
    .createHash("sha256")
    .update(list)
    .digest("hex")
    .slice(0, 12);
  const globalPaths = [
    "/",
    ...Object.keys(markets).map((key) => "/" + key),
    "/compare",
    ...["cn", ...Object.keys(markets)].map((key) => "/alternatives/" + key),
    ...budgets.map((b) => b.path),
    ...Object.entries(ideas).flatMap(([scene, plans]) =>
      Object.keys(plans).map((market) => "/ideas/" + market + "/" + scene)
    ),
    ...Object.keys(require("../data/sections.json")).map(
      (key) => "/category/" + key
    ),
    ...products.map((p) => "/product/" + p.id),
  ];
  const paths = [
    ...locales.flatMap((locale) =>
      globalPaths.map((p) => localPath(locale, p))
    ),
    "/cn",
    ...Object.keys(rooms).map((key) => "/rooms/" + key),
  ];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((p) => "  <url><loc>" + origin + p + "</loc></url>"),
    "</urlset>",
    "",
  ].join("\n");
  function write(file, content) {
    const dest = path.join(root, file);
    if (!fs.existsSync(dest) || fs.readFileSync(dest, "utf8") !== content)
      fs.writeFileSync(dest, content);
  }
  write("public/sitemap.xml", xml);
  write(
    "public/robots.txt",
    "User-agent: *\nAllow: /\n\nSitemap: " + origin + "/sitemap.xml\n"
  );
  write("public/market-index.json", list);
  write(
    "data/index-meta.json",
    JSON.stringify({
      date,
      cnDate: china.date,
      started,
      rateDate: exchange.date,
      rates: exchange.rates,
      version,
    })
  );
}
if (require.main === module) prepare();
module.exports = prepare;
