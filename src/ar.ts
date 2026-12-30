import catalogModels from "../data/ar-models.json";
import { axes, productHref, Size } from "./fit";
import type { Market, Product } from "./world";

export type Measured = Product & { size: Size };
export function measured(p: Product): p is Measured {
  return !!p.size;
}

// Regional SKUs can share the same model only for identical variants.
// Keep leading zeros. Model dimensions are checked against the catalog in CI.
const models: Record<string, string> = catalogModels;

export function asset({ id, size }: Pick<Measured, "id" | "size">) {
  if (models[id]) return "/ar/models/" + models[id];
  return "/ar/frames/" + axes.map((k) => Math.round(size[k] * 10)).join("-");
}

export const gaps = [0, 5, 10, 20];
export const defaultGap = 5;

// Catalog dimensions in cm. Models use metres, +Y up and +Z facing forward.
// Align backs to the same wall and use the first item's centre as the origin.
export function layout(items: Measured[], gap: number) {
  const first = items[0].size;
  let width = 0;
  const parts = items.map((p, i) => {
    if (i) width += gap;
    const left = width;
    const x = width + (p.size.w - first.w) / 2;
    const z = (p.size.d - first.d) / 2;
    width += p.size.w;
    const metres = (cm: number) => Math.round(cm * 100) / 10000 + "m";
    return {
      left,
      size: p.size,
      name: p.name,
      path: asset(p),
      offset: metres(x) + " 0m " + metres(z),
    };
  });
  return {
    parts,
    size: {
      w: Math.round(width * 10) / 10,
      d: Math.max(...items.map((p) => p.size.d)),
      h: Math.max(...items.map((p) => p.size.h)),
    },
  };
}

// Only public SKU numbers and the chosen gap travel in a shared fragment.
// Never include room dimensions, budgets or the rest of the saved list.
export function arPath(items: Measured[], market: Market, gap: number) {
  const path = productHref(items[0].id, market) + "#ar";
  return items.length === 1
    ? path
    : path +
        "=" +
        items
          .slice(1)
          .map((p) => p.id)
          .join(",") +
        ":" +
        gap;
}

export function parseScene(hash: string) {
  if (hash === "#ar") return { ids: [], gap: defaultGap };
  const match = /^#ar=(s?\d{8}(?:,s?\d{8})?):(\d{1,2})$/.exec(hash);
  if (match && gaps.includes(Number(match[2])))
    return { ids: match[1].split(","), gap: Number(match[2]) };
}

export function resolveScene(
  ids: string[],
  products: Product[],
  market: Market
) {
  return ids.map((id) => {
    const p = products.find((item) => item.id === id);
    if (!p || !measured(p) || !p.offers.some((o) => o.key === market))
      throw new Error("Unavailable AR item");
    return p;
  });
}
