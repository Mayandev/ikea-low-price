import {
  currencies,
  rooms,
  productLead,
  roomLead,
  roomImage,
} from "./previewFields.js";
// Only public article numbers and market codes reach preview metadata.
// The raw search string may contain local UI state. Never interpolate it.
const productId = /^s?\d{8}$/;
function info(url) {
  const market = url.searchParams.get("market");
  if (
    !Object.hasOwn(currencies, market) ||
    url.searchParams.getAll("market").length !== 1
  )
    return;
  return market;
}
function update(html, url, market, query, summary, image) {
  // Every value in the URL is allowlisted before this point. Keep the
  // canonical and hreflang references query-free to avoid SEO duplicates.
  const content =
    "https://furniradar.com" +
    url.pathname +
    "?" +
    new URLSearchParams({ market, ...query }).toString().replace(/&/g, "&amp;");
  const escape = (value) =>
    value.replace(
      /[&"<>]/g,
      (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" }[c])
    );
  return html.replace(
    /(<meta (?:property|name)="(og:url|og:image(?::secure_url)?|twitter:image|(?:og|twitter):description)" content=")([^"]*)"/g,
    (_, before, key, previous) => {
      const value =
        key === "og:url"
          ? content
          : key.endsWith(":description")
          ? escape(summary) + " · " + previous
          : image || previous;
      return before + value + '"';
    }
  );
}
export function productPreview(html, url, locale, product) {
  const market = info(url);
  if (!market) return html;
  const offer = product.offers?.find((o) => o.key === market);
  if (!offer) return html;
  return update(html, url, market, {}, productLead(locale, market, offer));
}

export async function roomPreview(html, url, locale, assets) {
  const market = info(url);
  const intent = url.searchParams.get("intent");
  const set = url.searchParams.get("set");
  if (
    !market ||
    !Object.hasOwn(rooms, intent) ||
    url.searchParams.getAll("intent").length !== 1 ||
    !set ||
    set.length > 79 ||
    url.searchParams.getAll("set").length !== 1 ||
    url.searchParams.has("item")
  )
    return html;
  const ids = set.split(".");
  if (
    ids.length < 2 ||
    ids.length > 8 ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => productId.test(id))
  )
    return html;
  const raw = html.match(
    /<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/
  )?.[1];
  if (!raw) return html;
  const parsed = JSON.parse(raw);
  if (parsed.page !== "/room-studio" || parsed.locale !== locale) return html;
  let data = parsed.props.pageProps;
  // The static page ships one regional catalog. Other markets use the
  // same public projection, kept off the regular browsing path.
  if (data.market !== market) {
    const response = await assets.fetch(
      "https://furniradar.com/_i18n/studio-" + market + ".json"
    );
    if (!response.ok) return html;
    data = await response.json();
    if (data.market !== market) return html;
  }
  const { items, decor } = data;
  const names = [],
    extras = new Set();
  let total = 0;
  for (const id of ids) {
    const main = items.find((p) => p.id === id);
    const accessory = !main && decor.find((p) => p.id === id);
    const offer = main
      ? main.offers.find((o) => o.key === market)
      : accessory?.local?.find((o) => o.market === market);
    if (
      !offer ||
      offer.member ||
      offer.expires ||
      offer.unit ||
      !Number.isFinite(offer.price) ||
      offer.price <= 0
    )
      return html;
    if (main) {
      if (
        extras.size ||
        names.length >= 3 ||
        main.slots?.[intent] !== names.length ||
        names.includes(main.name)
      )
        return html;
      names.push(main.name);
    } else {
      if (extras.has(offer.kind)) return html;
      extras.add(offer.kind);
    }
    total += Math.round(offer.price * 100);
  }
  if (names.length < 2) return html;
  return update(
    html,
    url,
    market,
    { intent, set },
    roomLead(locale, market, total / 100, names),
    roomImage(locale, intent)
  );
}
