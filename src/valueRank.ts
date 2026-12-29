import { unitPrice } from "./unitPrice";
import type { Alternative, Market, Offer } from "./world";

export type ValueRank = {
  entry: Alternative;
  other: Alternative;
  basis: "L" | "m²" | "ft²" | "oz" | "piece" | "pack";
  price: number;
  otherPrice: number;
  savings: number;
  count: number;
};

// Only homogeneous multipacks. "3 pieces" alone could be a kit.
const countable = new Set([
  "衣架",
  "厨房用巾",
  "Felt-tip pen",
  "Microfiber cloth",
  "Mikrofasertuch",
  "Sealing clip",
  "Spoon",
]);

function rate(description: string, type: string, offer: Offer) {
  const measure = unitPrice(description, offer);
  if (measure) return { basis: measure.unit, price: measure.price };
  const pack = offer.unit.match(/^([1-9]\d*) [个件条只](?:装)?$/);
  if (pack && countable.has(type))
    return { basis: "piece" as const, price: offer.price / Number(pack[1]) };
  return { basis: "pack" as const, price: offer.price };
}

type Candidate = Pick<ValueRank, "entry" | "basis" | "price"> & {
  offer: Offer;
};

// Return one winner per local comparison group. A benchmark is the next
// distinct higher price seen now, never an old price or a list-price discount.
export function buildValueRanks(
  entries: Alternative[],
  market: Market
): ValueRank[] {
  const local = new Map<string, { entry: Alternative; offer: Offer }>();
  const linked = new Set<string>();
  for (const entry of entries) {
    const { id, offers } = entry.product;
    const offer = offers.find((o) => o.key === market);
    if (
      !offer ||
      offer.member ||
      offer.expires ||
      !Number.isFinite(offer.price) ||
      offer.price <= 0
    )
      continue;
    local.set(id, { entry, offer });
    for (const lower of offer.alternatives || []) {
      linked.add(id);
      linked.add(lower);
    }
  }

  const groups = new Map<string, Candidate[]>();
  for (const { entry, offer } of local.values()) {
    const { product, description } = entry;
    const type = description.split(/[,，]/)[0].trim();
    if (!type) continue;
    const { basis, price } = rate(description, type, offer);
    const approved = linked.has(product.id);
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      (!approved && basis === "pack")
    )
      continue;
    // Keep the original local type, not a broad translated label. Outside
    // vetted alternatives, only compare measured options in the same series.
    const group = JSON.stringify([
      product.category,
      type,
      basis,
      approved || type === "衣架" ? "" : product.name,
      basis === "pack" ? offer.unit : "",
      /[,，]\s*(?:outdoor|draußen|für draußen|户外)(?:,|，|$)/i.test(
        description
      ),
    ]);
    const items = groups.get(group) || [];
    items.push({ entry, offer, basis, price });
    groups.set(group, items);
  }

  const results: ValueRank[] = [];
  for (const items of groups.values()) {
    items.sort(
      (a, b) =>
        a.price - b.price ||
        a.entry.product.id.localeCompare(b.entry.product.id)
    );
    const { entry, price, basis } = items[0];
    const other = items.find((row) => row.price > price);
    if (!other) continue;
    // Sticker comparisons must correspond to an actual local pairing.
    if (
      basis === "pack" &&
      !other.offer.alternatives?.includes(entry.product.id)
    )
      continue;
    const savings = Math.round(100 * (1 - price / other.price));
    if (savings < 1 || savings >= 100) continue;
    results.push({
      entry,
      other: other.entry,
      basis,
      price,
      otherPrice: other.price,
      savings,
      count: items.length,
    });
  }
  return results.sort(
    (a, b) =>
      Number(a.basis === "pack") - Number(b.basis === "pack") ||
      b.savings - a.savings ||
      a.entry.product.id.localeCompare(b.entry.product.id)
  );
}
