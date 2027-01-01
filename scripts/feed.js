// Server-side build only. Authorize a single pinned display file. Never
// forward credentials to a redirected host, client bundle or subprocess argv.
const assert = require("assert").strict;
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { createHash } = require("crypto");
const { gunzipSync } = require("zlib");
const markets = require("../data/markets.json");
const rooms = require("../public/roomMap.json");
const furnitureTypes = require("../data/furniture-types.json");

const dayMs = 86400000;
const maxBytes = 8 * 1024 * 1024;
const data = path.resolve(__dirname, "../data");
const source =
  "https://api.github.com/repos/Mayandev/furniradar-data/contents/display/current.json.gz?ref=";

function fields(obj, names) {
  assert(
    obj && typeof obj === "object" && !Array.isArray(obj),
    "Invalid record"
  );
  assert.deepEqual(
    Object.keys(obj).sort(),
    names.split(" ").sort(),
    "Unexpected feed fields"
  );
}

// Older pinned releases predate the official rankings. Only expose validated
// local signals, never an arbitrary product payload or unverified fallback.
function offerFields(p, names, domestic, verified = p.verified) {
  if (p.lowPrice !== undefined) {
    assert(
      p.lowPrice === true && (!domestic || verified),
      "Invalid low-price marker"
    );
    names += " lowPrice";
  }
  if (p.popularity === undefined) return fields(p, names);
  fields(p, names + " popularity");
  const signal = p.popularity;
  if (domestic) {
    fields(signal, "rank category");
    assert(
      verified &&
        Number.isInteger(signal.rank) &&
        signal.rank > 0 &&
        signal.rank <= 1000 &&
        typeof signal.category === "string" &&
        signal.category.trim() &&
        signal.category.length <= 80 &&
        !/[<>\x00-\x1f]/.test(signal.category),
      "Invalid category rank"
    );
  } else {
    fields(signal, "reviews");
    assert(
      Number.isInteger(signal.reviews) &&
        signal.reviews > 0 &&
        signal.reviews <= 10000000,
      "Invalid review count"
    );
  }
}

function time(day) {
  assert(
    typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day),
    "Invalid date"
  );
  const t = Date.parse(day);
  assert(
    Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === day,
    "Invalid date"
  );
  return t;
}

function positive(n) {
  assert(Number.isFinite(n) && n > 0, "Invalid price or exchange rate");
}

function checkManifest(m) {
  fields(m, "schema sha256 date cnDate revision");
  assert(
    typeof m.revision === "string" && /^[a-f0-9]{40}$/.test(m.revision),
    "Invalid display revision"
  );
  assert.equal(m.schema, 1);
  assert(
    typeof m.sha256 === "string" && /^[0-9a-f]{64}$/.test(m.sha256),
    "Invalid feed hash"
  );
  time(m.date);
  time(m.cnDate);
}

// Expand runs within the displayed window only. A gap stays a gap.
function expand(runs, day, p, kind) {
  assert(
    Array.isArray(runs) && runs.length && runs.length <= 90,
    "Invalid chart"
  );
  const end = time(day);
  const rows = [];
  let last = end - 90 * dayMs;
  for (const run of runs) {
    assert(Array.isArray(run) && run.length === 5, "Invalid chart run");
    const [start, stop, price, type, unit] = run;
    const from = time(start);
    const to = time(stop);
    assert(last < from && from <= to && to <= end, "Invalid chart range");
    positive(price);
    assert(
      ["REG", "FAM", "PMP", "NLP"].includes(type) && typeof unit === "string"
    );
    for (let t = from; t <= to; t += dayMs)
      rows.push([new Date(t).toISOString().slice(0, 10), price, type, unit]);
    last = to;
  }
  assert.deepEqual(
    rows[rows.length - 1],
    [day, p.price, kind, p.unit],
    "Chart and current quote disagree"
  );
  return rows;
}

function checkStats(s, rows, baseline, day) {
  assert(
    s &&
      typeof s === "object" &&
      !Array.isArray(s) &&
      Object.keys(s).every((k) =>
        ["history", "comparableSince", "added", "drop"].includes(k)
      ),
    "Unexpected offer fields"
  );
  if (rows.length > 1 || s.history !== undefined) assert.equal(s.history, true);
  if (s.added !== undefined)
    assert(
      s.added === rows[0][0] &&
        s.added > baseline &&
        time(day) - time(s.added) < 30 * dayMs
    );
  // A streak may predate the rolling window.
  if (s.comparableSince !== undefined)
    assert(
      s.history &&
        time(s.comparableSince) >= time(baseline) &&
        s.comparableSince < day
    );
  if (s.drop !== undefined) {
    fields(s.drop, "since previous");
    const { since, previous } = s.drop;
    assert(
      s.comparableSince &&
        since >= s.comparableSince &&
        since < day &&
        time(day) - time(since) < 30 * dayMs
    );
    assert(
      previous > rows[rows.length - 1][1] &&
        rows.some(([d, n]) => d === since && n === previous)
    );
  }
}

function decodeFeed(bytes, manifest) {
  checkManifest(manifest);
  assert(Buffer.isBuffer(bytes) && bytes.length <= maxBytes, "Feed too large");
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    manifest.sha256,
    "Feed checksum mismatch"
  );
  const feed = JSON.parse(
    gunzipSync(bytes, { maxOutputLength: 32 * 1024 * 1024 })
  );
  fields(
    feed,
    "schema date exchange entries china started stats charts" +
      (feed.furniture === undefined ? "" : " furniture")
  );
  const { furniture = {} } = feed;
  const { date, exchange, entries, china, started, stats, charts } = feed;
  assert.equal(feed.schema, 1);
  assert.equal(date, manifest.date);
  assert.equal(china.date, manifest.cnDate);
  fields(china, "date source verified products");
  assert(china.source.startsWith("https://www.ikea.cn/cn/zh/landing-page/"));
  fields(exchange, "date rates");
  assert(time(exchange.date) <= time(date));
  fields(exchange.rates, "EUR USD GBP CNY JPY AUD");
  Object.values(exchange.rates).forEach(positive);
  assert.equal(exchange.rates.EUR, 1);
  const keys = Object.keys(markets).join(" ");
  fields(entries, keys);
  fields(started, "cn " + keys);
  const history = {};
  for (const [key, products] of Object.entries({
    ...entries,
    cn: china.products,
  })) {
    const domestic = key === "cn";
    const day = domestic ? china.date : date;
    assert(time(started[key]) <= time(day));
    assert(Array.isArray(products) && products.length, "Missing market " + key);
    const seen = new Set();
    for (const p of products) {
      const code = key + "/" + p.id;
      assert(
        typeof p.id === "string" && /^s?\d{8}$/.test(p.id) && !seen.has(p.id),
        "Invalid or duplicate ID " + code
      );
      seen.add(p.id);
      assert(
        [p.name, p.description, p.image].every(
          (s) => typeof s === "string" && s.length
        )
      );
      assert.equal(typeof p.unit, "string");
      positive(p.price);
      let kind = "REG";
      if (domestic) {
        offerFields(
          p,
          "id name price unit description image rooms member expires date campaign verified",
          true
        );
        assert(/^\d{8}$/.test(p.id) && time(p.date) <= time(day));
        assert(
          Array.isArray(p.rooms) &&
            p.rooms.length &&
            p.rooms.every(
              (r) => typeof r === "string" && Array.isArray(rooms[r])
            )
        );
        assert(
          [p.verified, p.campaign, p.member].every(
            (v) => typeof v === "boolean"
          )
        );
        assert(
          /^https:\/\/www\.ikea\.cn\/cn\/zh\/images\/products\/[^/?#]+\.jpg$/.test(
            p.image
          )
        );
        if (p.expires !== "") time(p.expires);
        if (!p.verified) continue;
        assert(p.date === day && (!p.expires || p.expires >= day));
        kind = p.member ? "FAM" : p.expires ? "PMP" : "REG";
      } else {
        offerFields(
          p,
          "id name price currency description url image unit",
          false
        );
        const base = "https://www.ikea.com/" + markets[key].path + "/";
        assert.equal(p.currency, markets[key].currency, "Wrong currency");
        assert(
          p.url.startsWith(base + "p/") && p.url.endsWith("-" + p.id + "/"),
          "Invalid product URL"
        );
        assert(
          p.image.startsWith(base + "images/products/"),
          "Invalid image URL"
        );
      }
      const rows = expand(charts[code], day, p, kind);
      checkStats(stats[code], rows, started[key], day);
      history[code] = rows;
    }
  }
  assert(
    china.verified > 0 &&
      china.verified === china.products.filter((p) => p.verified).length
  );
  // The older low-price feed is still a valid release. A supplemental
  // quote is tied to its own market and check day and cannot replace it.
  assert(
    furniture && typeof furniture === "object" && !Array.isArray(furniture)
  );
  for (const [key, shelf] of Object.entries(furniture)) {
    const domestic = key === "cn";
    assert(domestic || Object.hasOwn(markets, key), "Invalid furniture market");
    fields(shelf, "date since items");
    const day = time(shelf.date);
    assert(
      time(shelf.since) <= day &&
        day <= Date.now() + dayMs &&
        time(domestic ? china.date : date) <= day + 7 * dayMs,
      "Invalid furniture date"
    );
    assert(Array.isArray(shelf.items) && shelf.items.length <= 600);
    const root = domestic
      ? "https://www.ikea.cn/cn/zh/"
      : "https://www.ikea.com/" + markets[key].path + "/";
    const seen = new Set(
      (domestic ? china.products : entries[key]).map((p) => p.id)
    );
    for (const p of shelf.items) {
      const code = key + "/" + p.id;
      assert(
        typeof p.id === "string" && /^s?\d{8}$/.test(p.id) && !seen.has(p.id),
        "Invalid or duplicate ID " + code
      );
      seen.add(p.id);
      let names = "id family name currency price unit description url image";
      if (p.outer !== undefined) {
        assert(
          Array.isArray(p.outer) &&
            p.outer.length === 3 &&
            p.outer.every(
              (cm) =>
                Number.isFinite(cm) &&
                cm > 0 &&
                cm <= 1000 &&
                Number.isInteger(cm * 10)
            ),
          "Invalid assembled dimensions"
        );
        names += " outer";
      }
      for (const flag of ["fresh", "lower", "bestseller"]) {
        if (p[flag] === undefined) continue;
        assert.equal(p[flag], true, "Unexpected furniture flag");
        names += " " + flag;
      }
      offerFields(p, names, domestic, true);
      assert(
        typeof p.family === "string" && Object.hasOwn(furnitureTypes, p.family),
        "Unknown furniture type"
      );
      assert(
        [p.name, p.description, p.unit].every(
          (s) => typeof s === "string" && !/[<>\x00-\x1f]/.test(s)
        ) &&
          p.name.trim() &&
          p.description.trim() &&
          p.name.length <= 125 &&
          p.description.length <= 320 &&
          p.unit.length <= 45
      );
      assert.equal(
        p.currency,
        domestic ? "CNY" : markets[key].currency,
        "Wrong currency"
      );
      positive(p.price);
      assert(
        p.price < 10000000 &&
          (key === "jp"
            ? Number.isInteger(p.price)
            : Math.round(p.price * 100) / 100 === p.price)
      );
      const images = root + "images/products/";
      assert(
        typeof p.url === "string" &&
          p.url.startsWith(root + "p/") &&
          p.url.endsWith("-" + p.id + "/") &&
          /^[a-z0-9-]+\/$/.test(p.url.slice(root.length + 2)),
        "Invalid product URL"
      );
      assert(
        typeof p.image === "string" &&
          p.image.startsWith(images) &&
          !p.image.includes("..") &&
          /^[a-zA-Z0-9_.-]+\.jpg(?:\?f=\w+)?$/.test(
            p.image.slice(images.length)
          ),
        "Invalid image URL"
      );
      const rows = expand(charts[code], shelf.date, p, "REG");
      assert(
        rows.every(([d, , kind]) => kind === "REG" && d >= shelf.since),
        "Invalid furniture chart"
      );
      checkStats(stats[code], rows, shelf.since, shelf.date);
      history[code] = rows;
    }
  }
  for (const records of [stats, charts])
    assert.equal(
      Object.keys(records).length,
      Object.keys(history).length,
      "Unexpected inactive quote"
    );
  return { date, exchange, entries, china, started, stats, history, furniture };
}

function loadFeed() {
  if (process.env.WORKERS_CI === "1")
    assert.equal(
      process.env.WORKERS_CI_BRANCH,
      "main",
      "Private builds require main"
    );
  const m = JSON.parse(
    fs.readFileSync(path.join(data, "release.json"), "utf8")
  );
  checkManifest(m);
  const file = m.sha256 + ".json.gz";
  const cache = path.join(data, ".feed");
  const target = path.join(cache, file);
  const read = (name) => {
    assert(fs.statSync(name).size <= maxBytes, "Feed too large");
    return decodeFeed(fs.readFileSync(name), m);
  };
  if (fs.existsSync(target)) return read(target);
  fs.mkdirSync(cache, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(cache, "fetch-"));
  const pending = path.join(tmp, file);
  try {
    // Do not inherit credentials, arbitrary Git settings or .curlrc.
    const env = {};
    for (const name of [
      "PATH",
      "SystemRoot",
      "HTTPS_PROXY",
      "https_proxy",
      "NO_PROXY",
      "no_proxy",
      "SSL_CERT_DIR",
      "SSL_CERT_FILE",
      "CURL_CA_BUNDLE",
    ])
      if (process.env[name]) env[name] = process.env[name];
    const token = (process.env.FURNIRADAR_FEED_TOKEN || "").trim();
    const options = [
      "-q",
      "-fsS",
      "--proto",
      "=https",
      "--retry",
      "2",
      "--connect-timeout",
      "10",
      "--max-time",
      "45",
      "--max-filesize",
      String(maxBytes),
      "-o",
      pending,
    ];
    assert(
      token,
      "Set FURNIRADAR_FEED_TOKEN in Cloudflare Build > Build variables and secrets for production"
    );
    assert(
      /^[a-zA-Z0-9_]+$/.test(token),
      "Invalid FURNIRADAR_FEED_TOKEN format. Paste only the token into the production build secret"
    );
    execFileSync("curl", [...options, "--header", "@-", source + m.revision], {
      env,
      timeout: 145000,
      input:
        "Accept: application/vnd.github.raw+json\nAuthorization: Bearer " +
        token +
        "\n",
      stdio: ["pipe", "ignore", "ignore"],
    });
    const feed = read(pending);
    fs.chmodSync(pending, 0o600);
    fs.renameSync(pending, target);
    return feed;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// Fetch before running validation and Next.js. They use the verified cache
// after the build script unsets the private repository credential.
if (require.main === module) loadFeed();
module.exports = { loadFeed, decodeFeed };
