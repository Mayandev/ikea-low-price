import type { Market, Product } from "./world";

// Call after filtering and sorting, before paginating. Insertion order keeps
// the first visible SKU (including the user's price sort) as the cover.
export function groupSeries(products: Product[], market: Market): Product[][] {
  const groups = new Map<string, Product[]>();
  for (const product of products) {
    const offer = product.offers.find((row) => row.key === market);
    if (!offer) continue;

    // A single series can include both loft beds and bunk beds. A broad
    // translated category alone isn't enough to declare them variants.
    const description =
      market === "cn" ? product.cnDescription : offer.description;
    const type =
      description?.split(/[，,]/, 1)[0] ??
      (market === "de" ? product.deType : market === "cn" ? "" : product.type);
    const key =
      product.name.trim() && type?.trim()
        ? JSON.stringify([
            product.name,
            product.category,
            product.label,
            type.trim(),
            offer.unit,
            !!offer.member,
            offer.expires,
          ])
        : product.id;
    const group = groups.get(key);
    if (group) group.push(product);
    else groups.set(key, [product]);
  }
  return Array.from(groups.values());
}
