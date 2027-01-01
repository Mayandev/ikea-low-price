import { batch } from "../scripts/arCatalog";
import { canPreview, furnitureType, Measured } from "./ar";
import { fits, Space } from "./fit";
import { current, Market, Product } from "./world";

const types = [
  "all",
  "sofas",
  "tables",
  "storage",
  "beds",
  "seating",
  "lighting",
  "organizers",
] as const;

function score(p: Measured) {
  if (p.name === "KNARREVIK") return 0;
  if (p.name === "BAGGEBO" && p.label === "书柜") return 1;
  if (p.name === "GLOSTAD" && p.label === "沙发") return 2;
  return 3;
}

// Keep the series order stable across static pages and interactive filters.
export function arShelf(
  products: Product[],
  market: Market,
  type: unknown = "all",
  requested = 1,
  max = 0,
  cheapest = false,
  space?: Space
) {
  const local = products
    .filter(canPreview)
    .filter((p) => p.offers.some((o) => o.key === market));
  const available = new Set(local.map(furnitureType));
  const categories = types.filter((t) => t === "all" || available.has(t));
  const selected = categories.find((t) => t === type) || "all";
  const collection = local.filter(
    (p) => selected === "all" || furnitureType(p) === selected
  );
  const price = (p: Measured) => current(p, market).price;
  const first: Measured[] = [],
    variants: Measured[] = [],
    seen = new Set<string>();
  // A variant in one category can also be a lead example in another.
  for (const p of local.sort((a, b) => score(a) - score(b))) {
    if (selected === "all" || furnitureType(p) === selected)
      (seen.has(p.name) ? variants : first).push(p);
    seen.add(p.name);
  }
  const candidates = first
    .concat(variants)
    .filter((p) => !max || price(p) <= max);
  const matches = candidates.filter((p) => fits(p.size, space));
  if (cheapest) matches.sort((a, b) => price(a) - price(b));
  const pages = Math.ceil(matches.length / batch);
  const page = Math.min(requested, Math.max(1, pages));
  const widths = collection.map((p) => p.size.w);
  const summary = {
    market,
    categories,
    selected,
    page,
    pages,
    total: matches.length,
    count: collection.length,
    widths: Array.from(new Set([Math.min(...widths), Math.max(...widths)])),
    minimum: Math.min(...collection.map(price)),
  };
  return {
    summary,
    candidates,
    visible: matches.slice((page - 1) * batch, page * batch),
    example: local.find((p) => p.name === "KNARREVIK"),
    second: local.find((p) => p.name === "BAGGEBO"),
  };
}

// For the first render, the server only sends the visible variants, in
// the requested language and currency. No other regions' offers or history.
export function cardRow(p: Measured, market: Market, locale?: string) {
  const offer = current(p, market);
  const { w, d, h } = p.size;
  return [
    p.id,
    p.name,
    p.label,
    p.category,
    w,
    d,
    h,
    p.image === "/featured/" + p.id + ".jpg" ? "" : p.image,
    offer.price,
    offer.unit,
    locale === "en" ? p.type : locale === "de-DE" ? p.deType : "",
    locale === "zh-CN" && market === "cn" ? p.cnName || "" : "",
    locale === "zh-CN" && market === "cn" ? p.cnDescription || "" : "",
    offer.cny,
    {
      ...(offer.family && { family: offer.family, checked: offer.checked }),
      ...(offer.family === "bed" &&
        offer.description && { description: offer.description }),
      ...(offer.lower && { lower: true }),
      ...(offer.lowPrice && { lowPrice: true }),
      ...(offer.expires && { expires: offer.expires }),
      ...(offer.member !== undefined && { member: offer.member }),
    },
    p.render || "",
  ] as const;
}
export function readCard(
  [
    id,
    name,
    label,
    category,
    w,
    d,
    h,
    image,
    price,
    unit,
    type,
    cnName,
    cnDescription,
    cny,
    offer,
    render,
  ]: ReturnType<typeof cardRow>,
  key: Market
): Measured {
  return {
    id,
    name,
    label,
    category,
    size: { w, d, h },
    image: image || "/featured/" + id + ".jpg",
    type,
    deType: type,
    cnName,
    cnDescription,
    render,
    offers: [{ key, price, unit, cny, ...offer }],
  };
}
