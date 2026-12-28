// Server only. Ship a small initial list in the HTML and fetch the searchable index separately.
import type { Budget } from "@/budget";
import fs from "fs";
import path from "path";
import {
  inSection,
  current,
  departments,
  defaultMarket,
  Observation,
  perPage,
  Product,
  Listing,
  Section,
  Meta,
  Detail,
  Market,
} from "@/world";

function read(file: string) {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), file), "utf8"));
}
const products: Product[] = read("public/market-index.json");
const meta: Meta = read("data/index-meta.json");
const byId = new Map(products.map((p) => [p.id, p]));
export const productIds = Array.from(byId.keys());

export function getListing(
  section: Section,
  locale?: string,
  budget?: Budget
): Listing {
  const region = section === "all" ? defaultMarket(locale) : section;
  const list = products.filter(
    (p) =>
      inSection(p, region) &&
      (!budget ||
        (current(p, region).price <= budget.max &&
          (budget.department === "all" ||
            p.category === departments[budget.department])))
  );
  return {
    section,
    meta,
    ...(budget && { budget }),
    initial: list.slice(0, perPage),
    total: list.length,
  };
}

type Source = {
  id: string;
  description: string;
  url: string;
};
let snapshot: {
  entries: Record<Market, Source[]>;
  history: Record<string, Observation[]>;
};
const cnHistory: Record<string, Observation[]> = read("data/cn-history.json");
export function getDetail(id: string): Detail {
  const product = byId.get(id)!;
  if (!snapshot) snapshot = read("data/global.json");
  const sources = product.offers.map(({ key }) => {
    if (key === "cn")
      return {
        key,
        description: product.cnDescription!,
        url: "https://www.ikea.cn/cn/zh/p/" + id + "/",
        history: cnHistory[id],
      };
    const { url, description } = snapshot.entries[key].find(
      (row) => row.id === id
    )!;
    return {
      key,
      url,
      description,
      history: snapshot.history[key + "/" + id],
    };
  });
  const candidates = products
    .filter((p) => p.id !== id && p.category === product.category)
    .sort(
      (a, b) =>
        Number(b.label === product.label) - Number(a.label === product.label)
    );
  const related = Array.from(
    new Set(
      product.offers.flatMap(({ key }) =>
        candidates.filter((p) => inSection(p, key)).slice(0, 4)
      )
    )
  );
  return { product, meta, related, sources };
}

export function getDepartment(name: string) {
  const catalogue = products.filter((p) => p.category === name);
  const labels = Array.from(new Set(catalogue.map((p) => p.label)));
  const groups = labels
    .map((label) => ({
      label,
      items: catalogue
        .filter((p) => p.label === label)
        .map((p) => ({ id: p.id, name: p.name, offer: p.offers[0] }))
        .sort((a, b) => a.offer.cny - b.offer.cny),
    }))
    .sort((a, b) => b.items.length - a.items.length);
  return { name, meta, groups, total: catalogue.length };
}

export function getIdea(ids: string[], market: Market) {
  const products = ids.flatMap((id) => {
    const p = byId.get(id);
    return p && inSection(p, market) ? [p] : [];
  });
  return { products, meta };
}
