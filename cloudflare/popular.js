// One SQLite-backed object per market. Only daily totals cross the storage boundary.
const DAYS = 30;
const DAY_MS = 86400000;
const today = () => Math.floor(Date.now() / DAY_MS);

export class MarketPopularity {
  constructor(ctx) {
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS activity (
      day INTEGER, sku TEXT, views INTEGER, saves INTEGER, clicks INTEGER,
      PRIMARY KEY (day, sku)
    ) WITHOUT ROWID`);
  }

  async fetch(request) {
    const day = today();
    if (request.method === "POST") {
      const { id, action } = await request.json();
      this.sql.exec(
        `INSERT INTO activity VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(day, sku) DO UPDATE SET
           views = views + excluded.views,
           saves = saves + excluded.saves,
           clicks = clicks + excluded.clicks`,
        day,
        id,
        Number(action === "view"),
        Number(action === "save"),
        Number(action === "click")
      );
      this.cached = null;
      if ((await this.storage.getAlarm()) === null) {
        await this.storage.setAlarm((day + DAYS) * DAY_MS);
      }
      return new Response(null, { status: 204 });
    }
    // A write or a UTC day boundary invalidates the in-memory result.
    if (this.cached?.day !== day) {
      const items = this.sql
        .exec(
          `SELECT sku AS id, SUM(views) AS views, SUM(saves) AS saves, SUM(clicks) AS clicks
         FROM activity WHERE day BETWEEN ? AND ? GROUP BY sku
         HAVING SUM(views + saves + clicks) >= 3
         ORDER BY SUM(views + 3*saves + 2*clicks) DESC,
                  SUM(saves) DESC, SUM(clicks) DESC, sku`,
          day - DAYS + 1,
          day
        )
        .toArray();
      this.cached = { day, items };
    }
    return Response.json(this.cached.items);
  }

  // Clear old counters even if no further requests arrive in this market.
  async alarm() {
    this.sql.exec("DELETE FROM activity WHERE day < ?", today() - DAYS + 1);
    const [{ first }] = this.sql
      .exec("SELECT MIN(day) AS first FROM activity")
      .toArray();
    if (first !== null) await this.storage.setAlarm((first + DAYS) * DAY_MS);
  }
}

// Assets and script are versioned together. Cache data only, never request streams.
let catalog;
async function activeProducts(assets) {
  if (!catalog) {
    const index = await assets.fetch(
      "https://furniradar.com/market-index.json"
    );
    if (!index.ok) throw new Error("Catalog unavailable");
    const products = await index.json();
    catalog = new Set(
      products.flatMap(({ id, offers }) =>
        offers.map(({ key }) => key + "/" + id)
      )
    );
  }
  return catalog;
}

async function readEvent(request) {
  if (!request.body) return;
  // Limit bytes also for chunked requests without a Content-Length.
  const bytes = new Uint8Array(128);
  let offset = 0;
  for await (const chunk of request.body) {
    if (offset + chunk.length > bytes.length) return;
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset)));
  } catch {
    return;
  }
  if (
    typeof data?.id === "string" &&
    /^s?\d{8}$/.test(data.id) &&
    ["view", "save", "click"].includes(data.action) &&
    Object.keys(data).length === 2
  )
    return data;
}

const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
  "X-Content-Type-Options": "nosniff",
};
const empty = (status) => new Response(null, { status, headers });

// A product's pre-rendered HTML already contains Next's full page props.
// Reuse that copy for client navigation instead of uploading a second
// static asset for every SKU and language. Only address our own HTML.
async function productData(assets, method, [, build, locale, id]) {
  if (method !== "GET" && method !== "HEAD") {
    return new Response(null, {
      status: 405,
      headers: { ...headers, Allow: "GET, HEAD" },
    });
  }
  const prefix = locale === "zh-CN" ? "" : "/" + locale;
  try {
    const page = await assets.fetch(
      "https://furniradar.com" + prefix + "/product/" + id
    );
    if (!page.ok) return empty(page.status === 404 ? 404 : 503);
    const json = (await page.text()).match(
      /<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/
    )?.[1];
    if (!json) return empty(503);
    const data = JSON.parse(json);
    if (
      data.buildId !== build ||
      data.locale !== locale ||
      data.page !== "/product/[id]" ||
      data.query?.id !== id ||
      data.props?.pageProps?.product?.id !== id ||
      data.props.__N_SSG !== true
    )
      return empty(404);
    return new Response(method === "HEAD" ? null : JSON.stringify(data.props), {
      headers: {
        ...headers,
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return empty(503);
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Static assets would otherwise bypass the Worker, including HTML pages.
    // Keep the host fixed even for paths beginning with a double slash.
    if (url.protocol === "http:" && url.hostname === "furniradar.com") {
      url.protocol = "https:";
      const status = ["GET", "HEAD"].includes(request.method) ? 301 : 308;
      return Response.redirect(url.href, status);
    }
    const data = url.pathname.match(
      /^\/_next\/data\/([\w-]{1,80})\/(zh-CN|en|ja|de-DE)\/product\/(s?\d{8})\.json$/
    );
    if (data) return productData(env.ASSETS, request.method, data);
    const market = url.pathname.match(
      /^\/api\/popular\/(cn|us|gb|de|jp|au)$/
    )?.[1];
    if (!market) return env.ASSETS.fetch(request);
    if (request.method !== "POST" && request.method !== "GET") {
      return new Response(null, {
        status: 405,
        headers: { ...headers, Allow: "GET, POST" },
      });
    }
    try {
      let event;
      if (request.method === "POST") {
        const h = request.headers;
        if (
          h.get("Origin") !== url.origin ||
          (h.has("Sec-Fetch-Site") &&
            h.get("Sec-Fetch-Site") !== "same-origin") ||
          /bot\b|spider|crawler|headless/i.test(h.get("User-Agent") || "")
        )
          return empty(403);
        if (!/^application\/json(?:;|$)/i.test(h.get("Content-Type") || ""))
          return empty(415);
        event = await readEvent(request);
        if (!event) return empty(400);
      }

      const products = await activeProducts(env.ASSETS);
      const active = (id) => products.has(market + "/" + id);
      const store = env.POPULAR.getByName(market);
      if (event) {
        if (!active(event.id)) return empty(400);
        const { success } = await env.POPULAR_LIMIT.limit({
          key: [market, event.id, event.action].join("/"),
        });
        if (!success) return empty(429);
        // Never forward request headers, referrer, cookies, query strings or IP.
        const result = await store.fetch("https://popular/", {
          method: "POST",
          body: JSON.stringify(event),
        });
        return empty(result.ok ? 204 : 503);
      }

      const result = await store.fetch("https://popular/");
      if (!result.ok) return empty(503);
      const items = (await result.json())
        .filter(({ id }) => active(id))
        .slice(0, 100);
      return Response.json({ items, days: DAYS }, { headers });
    } catch {
      return empty(503);
    }
  },
};
