const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const classify = require("./categories");
const { locales, origin, localPath } = require("./site");
const root = path.resolve(__dirname, "..");
const rooms = require("../public/roomMap.json");
const markets = require("../data/markets.json");
const picks = require("../data/featured.json");

function prepare() {
  const { entries, date, exchange } = JSON.parse(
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
  const order = [
    ...new Set([...picks.filter((id) => groups.has(id)), ...groups.keys()]),
  ];
  const products = order.map((id) => {
    const rows = groups.get(id);
    const primary = rows.us || rows.gb || rows.jp || rows.au || rows.de;
    const offers = Object.entries(rows)
      .map(([key, r]) => ({
        key,
        price: r.price,
        unit: r.displayPrice
          .split("/")
          .slice(1)
          .join("/")
          .replace(/^(\d+) (pack|Stück)$/, "$1 件装")
          .replace(/^(piece|St\.)$/, "件"),
        cny:
          Math.round(
            (100 * r.price * exchange.rates.CNY) / exchange.rates[r.currency]
          ) / 100,
      }))
      .sort((a, b) => a.cny - b.cny);
    const image =
      picks.includes(id) &&
      fs.existsSync(path.join(root, "public/featured", id + ".jpg"))
        ? "/featured/" + id + ".jpg"
        : primary.image.replace("?f=xxs", "?f=xs");
    return {
      id,
      name: primary.name,
      image,
      type: primary === rows.de ? "" : primary.description.split(",")[0],
      deType: rows.de ? rows.de.description.split(",")[0] : "",
      ...classify(primary.description),
      offers,
    };
  });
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
      rateDate: exchange.date,
      rates: exchange.rates,
      version,
    })
  );
}
if (require.main === module) prepare();
module.exports = prepare;
