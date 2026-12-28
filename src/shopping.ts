import type { Market, Product } from "./world";

export type Quantities = Record<string, number>;

export function quantity(n: number | undefined) {
  return n && Number.isInteger(n) && n >= 1 && n <= 99 ? n : 1;
}

// Each price is for the entire unit or pack listed by this market.
// Sum integer hundredths, never currency conversions or another market's price.
export function quote(
  products: Product[],
  market: Market,
  quantities: Quantities = {}
) {
  let units = 0,
    cents = 0;
  const local: Product[] = [],
    unavailable: Product[] = [];
  for (const p of products) {
    const offer = p.offers.find((o) => o.key === market);
    if (!offer) {
      unavailable.push(p);
      continue;
    }
    const n = quantity(quantities[p.id]);
    units += n;
    cents += Math.round(offer.price * 100) * n;
    local.push(p);
  }
  return { local, unavailable, units, total: cents / 100 };
}
