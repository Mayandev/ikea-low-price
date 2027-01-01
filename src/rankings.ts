import { Alternative, Market, Product, current } from "./world";

export const lists = ["value", "popular"] as const;
export type List = typeof lists[number];
export const rankPath = (market: Market, kind: List) =>
  "/rankings/" + market + "/" + kind;

export type Signal = { rank: number; category: string } | { reviews: number };
export type OfficialPick = Alternative & { signal: Signal };
export type Activity = {
  id: string;
  views: number;
  saves: number;
  clicks: number;
};
export const score = (item: Activity) =>
  item.views + 3 * item.saves + 2 * item.clicks;

// China only publishes a rank *within* each named category. Keep ties visible.
// Several colour variants can share one IKEA rating or bestseller badge.
export function officialPicks(items: OfficialPick[], market: Market) {
  const weight = ({ signal }: OfficialPick) =>
    "rank" in signal ? -signal.rank : signal.reviews;
  const best = new Map<string, OfficialPick>();
  for (const entry of items) {
    const { product: p, signal } = entry;
    if (
      !p.offers.some((o) => o.key === market) ||
      (market === "cn" ? !("rank" in signal) : !("reviews" in signal))
    )
      continue;
    const key = p.name + "/" + ("rank" in signal ? signal.category : p.label);
    const prev = best.get(key);
    if (
      !prev ||
      weight(entry) > weight(prev) ||
      (weight(entry) === weight(prev) &&
        current(p, market).price < current(prev.product, market).price)
    )
      best.set(key, entry);
  }
  return Array.from(best.values()).sort((a, b) => weight(b) - weight(a));
}

export const rankPageSize = 12;
export type RankedId = { id: string; signal: Signal; cnName?: string };

// Preserve the official order, including ties. Rehydrate only this market's
// public cards when the visitor requests more than the first twelve.
export function restorePicks(
  products: Product[],
  market: Market,
  order: RankedId[]
): OfficialPick[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return order.flatMap(({ id, signal, cnName }) => {
    const p = byId.get(id);
    const offer = p?.offers.find((o) => o.key === market);
    if (!p || !offer) return [];
    return [
      {
        product: cnName ? { ...p, cnName } : p,
        description:
          (market === "cn" ? p.cnDescription : offer.description) || "",
        signal,
      },
    ];
  });
}

export function activePicks(
  products: Product[],
  market: Market,
  activity: Activity[]
) {
  const byId = new Map(products.map((p) => [p.id, p]));
  return activity.flatMap((row) => {
    const p = byId.get(row.id);
    if (!p || current(p, market).key !== market) return [];
    return [
      {
        product: p,
        description: market === "cn" ? p.cnDescription || "" : "",
        activity: row,
      },
    ];
  });
}
