import { decorCatalog } from "./studioDecor";
import { roomSlots, studioPieces } from "./studioPlans";
import type { Market, Product } from "./world";

// The planner, initial HTML and sharing crawler must agree on the same
// articles and prices. Do not ship offers for markets that aren't in use.
export function studioData(products: Product[], market: Market) {
  const items = studioPieces(products, market).flatMap(
    ({ model, price, product }) => {
      const { id, name, size, label, type, deType } = product;
      const slots = roomSlots(model, name);
      const local = product.offers.find((o) => o.key === market);
      if (!size || !Object.keys(slots).length) return [];
      return [
        {
          id,
          name,
          size,
          label,
          type,
          deType,
          slots,
          offers: [
            {
              key: market,
              price,
              ...(local?.lowPrice && { lowPrice: true }),
              ...(local?.lower && { lower: true }),
            },
          ],
        },
      ];
    }
  );
  const decor = decorCatalog(products).flatMap(({ local, ...info }) => {
    const offer = local.find((o) => o.market === market);
    return offer ? [{ ...info, local: [offer] }] : [];
  });
  return { market, items, decor };
}
