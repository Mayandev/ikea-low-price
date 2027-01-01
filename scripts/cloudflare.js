// Next's i18n router is not supported by next export. Package the pre-rendered
// HTML and locale-specific data files only. No Node server or API routes.
const fs = require("fs");
const path = require("path");
const assert = require("assert").strict;
const { locales, defaultLocale, localPath, origin } = require("./site");
const { routes, notFoundRoutes } = require("../.next/prerender-manifest.json");
const build = fs.readFileSync(".next/BUILD_ID", "utf8").trim();
const output = "cloudflare/dist";
const pages = ".next/server/pages";
assert(/^[\w-]+$/.test(build));
assert.equal(origin, "https://furniradar.com");
const destinations = new Set();
function copy(source, dest) {
  const target = path.join(output, dest);
  assert(target.startsWith(output + "/") && !destinations.has(target), dest);
  destinations.add(target);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}
function tree(source, dest) {
  for (const file of fs.readdirSync(source, { withFileTypes: true })) {
    if (file.name.startsWith(".")) continue;
    const src = path.join(source, file.name);
    const target = path.join(dest, file.name);
    assert(!file.isSymbolicLink(), "Do not publish linked files: " + src);
    if (file.isDirectory()) tree(src, target);
    else if (file.isFile()) {
      if (
        source === "public" &&
        ["catalog.json", "roomMap.json"].includes(file.name)
      )
        continue;
      // Default deny data exports, archives and build inputs. Next's own
      // generated route data is copied below, separately from public assets.
      if (src.startsWith("public/")) {
        assert(
          target === "market-index.json" ||
            /\.(avif|css|glb|ico|jpe?g|png|svg|ttf|txt|usdz|webmanifest|webp|woff2?|xml)$/i.test(
              target
            ) ||
            /^ar\/viewer\/model-viewer-[0-9.]+\.min\.js$/.test(target),
          "Unexpected public asset: " + src
        );
      }
      copy(src, target);
    }
  }
}
fs.rmSync(output, { force: true, recursive: true });
assert(
  !fs.existsSync("public/data.json"),
  "Remove the legacy raw catalogue before publishing"
);
tree("public", "");
tree(".next/static", "_next/static");
copy("cloudflare/_headers", "_headers");
let total = 0;
for (const [route, entry] of Object.entries(routes)) {
  if (notFoundRoutes.includes(route)) continue;
  assert.equal(
    entry.initialRevalidateSeconds,
    false,
    "ISR requires a runtime: " + route
  );
  const [, locale, ...rest] = route.split("/");
  assert(locales.includes(locale), route);
  const url = localPath(locale, "/" + rest.join("/"));
  const file = pages + route;
  const html = fs.readFileSync(file + ".html", "utf8");
  const json = fs.readFileSync(file + ".json", "utf8");
  for (const payload of [html, json]) {
    assert(
      !/"(?:history|changes|charts|series)"\s*:\s*\[\s*\[\s*"\d{4}-\d{2}-\d{2}"/.test(
        payload
      ),
      "Daily prices in " + route
    );
    assert(
      !/"(?:history|changes)"\s*:\s*\[|"charts"\s*:/.test(payload),
      "Unexpected raw history in " + route
    );
  }
  assert(html.includes('rel="canonical" href="' + origin + url + '"'), url);
  assert(html.includes("gtag/js?id=G-608XD1X6ET"), "Missing production GA4 ID");
  assert(!html.includes("/_next/image?"), "Use unoptimized images for " + url);
  copy(file + ".html", url === "/" ? "index.html" : url.slice(1) + ".html");
  // Next 12's client constructs /_next/data/{build}/{locale}[/...].json,
  // including the default locale (unlike the public HTML URLs).
  if (rest[0] === "product") {
    // Fail the build if a framework change would make the Worker serve
    // anything other than the exact JSON that Next would have served.
    const embedded = JSON.parse(
      html.match(/<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/)[1]
    );
    assert.equal(embedded.buildId, build);
    assert.equal(embedded.locale, locale);
    assert.equal(embedded.page, "/product/[id]");
    assert.equal(embedded.query.id, rest[1]);
    assert.equal(embedded.props.pageProps.product.id, rest[1]);
    assert.equal(embedded.props.__N_SSG, true);
    assert.deepEqual(embedded.props, JSON.parse(json), route);
  } else {
    copy(file + ".json", "_next/data/" + build + route + ".json");
  }
  total++;
}
copy(pages + "/" + defaultLocale + "/404.html", "404.html");
assert(
  destinations.size <= 20000,
  "Check Cloudflare's static asset count limit"
);
console.log(
  "Packaged",
  total,
  "pages in",
  destinations.size,
  "files for Workers"
);
