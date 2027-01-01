const fs = require("fs");
const path = require("path");
const { buildMatches } = require("./alternatives");
const crypto = require("crypto");
const { loadFeed } = require("./feed");
const classifyChina = require("./chinaCategories");
const classify = require("./categories");
const { locales, origin, localPath } = require("./site");
const root = path.resolve(__dirname, "..");
const rooms = require("../public/roomMap.json");
const markets = require("../data/markets.json");
const { budgets } = require("./budgets");
const ideas = require("../data/ideas.json");
const picks = require("../data/featured.json");
const furnitureTypes = require("../data/furniture-types.json");
const dimensions = require("../data/dimensions.json");
const models = require("../data/ar-models.json");
const palette = require("../data/studio-palette.json");
const { furniturePages, outerSize } = require("./furnitureCatalog");

function prepare() {
  const { entries, date, exchange, history, china, started, stats, furniture } =
    loadFeed();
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
  for (const item of china.products) {
    if (!item.verified) continue;
    if (!groups.has(item.id)) groups.set(item.id, {});
    groups.get(item.id).cn = item;
  }
  for (const [key, shelf] of Object.entries(furniture)) {
    for (const item of shelf.items) {
      if (!groups.has(item.id)) groups.set(item.id, {});
      groups.get(item.id)[key] = item;
    }
  }
  // A mix of categories for the first two rows. Only verified local offers
  // qualify, so a discontinued pick falls back to the next available item.
  const chinaPicks = [
    "60246198", // MARIUS
    "90358491", // SVALLET
    "70590764", // FODERTRÅG
    "10557079", // TROMMA
    "40378670", // KALAS
    "80494880", // DRÖNJÖNS
    "00488821", // GLOSTAD
    "10613909", // VESKEN
    "20609596", // FRÖFINK
    "10221317", // KRAMIG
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
        const selection = {
          ...(r.lowPrice && { lowPrice: true }),
          ...(r.family
            ? {
                family: r.family,
                checked: furniture[key].date,
                ...(r.fresh && { fresh: true }),
                ...(r.bestseller && { bestseller: true }),
                ...(r.lower && { lower: true }),
              }
            : {}),
        };
        if (key === "cn") {
          return {
            key,
            price: r.price,
            cny: r.price,
            unit: r.unit,
            ...selection,
            ...stats["cn/" + id],
            ...(r.expires && { expires: r.expires }),
            ...((r.member || r.expires) && { member: r.member }),
          };
        }
        return {
          key,
          price: r.price,
          unit: r.unit,
          description: r.description,
          ...selection,
          ...stats[key + "/" + id],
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
    // The reviewed model footprint can include parts such as chair casters.
    const size = dimensions[id] || outerSize(rows);
    // Keep the original classification for mixed-market low-price articles.
    let classification = international
      ? classify(primary.description)
      : classifyChina(primary.description);
    const family = Object.values(rows).find((row) => row.family)?.family;
    if (
      family &&
      (Object.values(rows).every((row) => row.family) ||
        classification.category === "其他")
    ) {
      const [category, label] = furnitureTypes[family];
      const sleeper =
        family === "sofa" &&
        Object.values(rows).some((row) =>
          /sofa[- ]?bed|sleeper|schlafsofa|bettsofa|沙发床/i.test(
            row.description.split(/[,，]/)[0]
          )
        );
      classification = { category, label: sleeper ? "沙发床" : label };
    }
    return {
      id,
      ...(size && { size: { w: size[0], d: size[1], h: size[2] } }),
      ...(palette[models[id]] && { render: models[id] }),
      name: primary.name
        .split(" / ")
        .map((part) => part.replace(/\s*[\u4e00-\u9fff].*$/, ""))
        .join(" / "),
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
      ...classification,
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
  const { catalogPages } = require("./arCatalog");
  const globalPaths = [
    "/",
    ...Object.keys(markets).map((key) => "/" + key),
    "/compare",
    "/ikea-ar",
    "/room-studio",
    ...catalogPages(products, models).map(({ path }) => path),
    ...furniturePages(products).map(({ path }) => path),
    ...["cn", ...Object.keys(markets)].map((key) => "/alternatives/" + key),
    ...["cn", ...Object.keys(markets)].flatMap((key) =>
      ["value", "popular"].map((kind) => "/rankings/" + key + "/" + kind)
    ),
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
  // Only the bounded public display window is available to static page generation.
  write(
    "data/.feed/display.json",
    JSON.stringify({ entries, history, china, furniture })
  );
  write("public/sitemap.xml", xml);
  write(
    "public/robots.txt",
    "User-agent: *\nAllow: /\n\nSitemap: " + origin + "/sitemap.xml\n"
  );
  // Self-host the standalone ESM bundle. Only the on-demand preview loads it.
  const viewer = require.resolve("@google/model-viewer");
  const folder = "public/ar/viewer/";
  fs.mkdirSync(path.join(root, folder), { recursive: true });
  const viewerVersion =
    require("../package.json").dependencies["@google/model-viewer"];
  write(
    folder + "model-viewer-" + viewerVersion + ".min.js",
    fs.readFileSync(viewer, "utf8")
  );
  for (const [name, entry] of [
    ["model-viewer", viewer],
    ["three", require.resolve("three")],
  ]) {
    const license = path.resolve(path.dirname(entry), "../LICENSE");
    write(folder + name + "-LICENSE.txt", fs.readFileSync(license, "utf8"));
  }
  write("public/market-index.json", list);
  // Use only the fields already displayed in the first-party catalog.
  // Keep the regional IKEA image used by the furniture pages.
  fs.mkdirSync(path.join(root, "public/browse"), { recursive: true });
  for (const key of ["cn", ...Object.keys(markets)]) {
    const local = products.flatMap(
      ({ offers, cnName, cnDescription, ...product }) => {
        const offer = offers.find((o) => o.key === key);
        const photo =
          offer?.family &&
          !product.image.startsWith("/") &&
          groups.get(product.id)[key].image;
        return offer
          ? [
              {
                ...product,
                ...(photo && { image: photo.replace("?f=xxs", "?f=xs") }),
                ...(key === "cn" && cnName && { cnName, cnDescription }),
                offers: [offer],
              },
            ]
          : [];
      }
    );
    write("public/browse/" + key + ".json", JSON.stringify(local));
    write(
      "public/browse/ar-" + key + ".json",
      JSON.stringify(local.filter((p) => p.size && models[p.id]))
    );
  }
  write(
    "data/index-meta.json",
    JSON.stringify({
      date,
      cnDate: china.date,
      started,
      furniture: Object.fromEntries(
        Object.entries(furniture).map(([key, shelf]) => [
          key,
          { date: shelf.date, count: shelf.items.length },
        ])
      ),
      rateDate: exchange.date,
      rates: exchange.rates,
      version,
    })
  );
}
if (require.main === module) prepare();
module.exports = prepare;
