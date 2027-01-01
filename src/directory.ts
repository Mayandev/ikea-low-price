import type { Market, Offer, Product } from "./world";

export type DirectoryProduct = {
  id: string;
  name: string;
  cnName?: string;
  image: string;
  offers: (Pick<
    Offer,
    | "key"
    | "price"
    | "cny"
    | "unit"
    | "member"
    | "expires"
    | "lower"
    | "lowPrice"
  > & { description: string })[];
};

export type DirectoryItem = Pick<
  DirectoryProduct,
  "id" | "name" | "cnName" | "image"
> & {
  offer: DirectoryProduct["offers"][number];
  markets: Market[];
};

// Out-of-market products need only a name and a link for the index.
// The local catalogue already includes the public text and campaign flags.
export function directoryProduct(
  p: Product,
  market: Market | "all"
): DirectoryProduct {
  const { id, name, image, cnName } = p;
  const offers = p.offers
    .filter((o) => market === "all" || o.key === market)
    .map(
      ({
        key,
        price,
        cny,
        unit,
        member,
        expires,
        lower,
        lowPrice,
        description,
      }) => ({
        key,
        price,
        cny,
        unit,
        description: (key === "cn" ? p.cnDescription : description) || "",
        ...(expires && { expires }),
        ...(member && { member }),
        ...(lower && { lower }),
        ...(lowPrice && { lowPrice }),
      })
    );
  if (!offers.length) return { id, name, image: "", offers };
  return { id, name, image, ...(cnName && { cnName }), offers };
}

// One family only within a single subcategory. A shared IKEA name is not
// evidence of identical dimensions, packaging, or interchangeable products.
export function directoryGroups(
  groups: { label: string; items: DirectoryProduct[] }[],
  scope: Market | "all",
  catalog?: Product[]
) {
  const byId = catalog && new Map(catalog.map((p) => [p.id, p]));
  const other: { label: string; name: string; ids: string[] }[] = [];
  let count = 0;
  let series = 0;
  const sections = groups.flatMap(({ label, items }, index) => {
    const families = new Map<string, DirectoryItem[]>();
    const missing = new Map<string, string[]>();
    for (const initial of items) {
      const fresh = byId?.get(initial.id);
      const { offers, ...product } = fresh
        ? directoryProduct(fresh, scope)
        : initial;
      // The price index already orders offers by the same reference currency.
      const offer =
        scope === "all" ? offers[0] : offers.find((o) => o.key === scope);
      if (!offer) {
        const ids = missing.get(product.name) || [];
        ids.push(product.id);
        missing.set(product.name, ids);
        continue;
      }
      const variants = families.get(product.name) || [];
      variants.push({ ...product, offer, markets: offers.map((o) => o.key) });
      families.set(product.name, variants);
      count++;
    }
    missing.forEach((ids, name) => other.push({ label, name, ids }));
    if (!families.size) return [];
    series += families.size;
    const byPrice = (a: DirectoryItem, b: DirectoryItem) =>
      scope === "all"
        ? a.offer.cny - b.offer.cny
        : a.offer.price - b.offer.price;
    const rows = Array.from(families.values(), (variants) =>
      variants.sort(byPrice)
    ).sort((a, b) => byPrice(a[0], b[0]));
    return [{ label, id: "group-" + index, rows }];
  });
  return { sections, series, count, other };
}
