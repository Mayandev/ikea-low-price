import { readMax } from "./budget";
import { cents } from "./planning";
import type { Market, Offer, Product } from "./world";

type Match = { product: Product; offer: Offer; gap: number };

// Search and category filters have already been applied. Never relax them,
// convert another market's price, or suggest an unrepresentable new ceiling.
export function nearBudget(
  products: Product[],
  market: Market,
  max: number
): Match | undefined {
  if (!readMax(String(max), market)) return;
  let best: Match | undefined;
  for (const product of products) {
    const offer = product.offers.find((o) => o.key === market);
    if (!offer || !readMax(String(offer.price), market)) continue;
    const gap = (cents(offer.price) - cents(max)) / 100;
    if (gap <= 0) return;
    if (
      !best ||
      gap < best.gap ||
      (gap === best.gap && best.offer.member && !offer.member)
    )
      best = { product, offer, gap };
  }
  return best;
}
