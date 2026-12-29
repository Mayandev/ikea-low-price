// Server only. Ship a small initial list in the HTML and fetch the searchable index separately.
import swaps from "../../data/idea-swaps.json";
import type { DirectoryProduct } from "@/directory";
import type { Budget } from "@/budget";
import fs from "fs";
import path from "path";
import {
  Alternative,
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
const snapshot: {
  entries: Record<Market, Source[]>;
  history: Record<string, Observation[]>;
} = read("data/global.json");
const cnHistory: Record<string, Observation[]> = read("data/cn-history.json");
const sourcesById = new Map<string, Source>();
for (const [key, rows] of Object.entries(snapshot.entries)) {
  for (const row of rows) sourcesById.set(key + "/" + row.id, row);
}
// Bound the payload per offer as daily observations accumulate. Keep the
// original dated Chinese archive visible without treating it as a current run.
function visibleHistory(rows: Observation[]) {
  const cutoff = Date.parse(rows[rows.length - 1][0]) - 89 * 86400000;
  return rows.filter(
    ([day]) => day <= "2023-07-16" || Date.parse(day) >= cutoff
  );
}
function source(product: Product, key: Market) {
  if (key === "cn")
    return {
      url: "https://www.ikea.cn/cn/zh/p/" + product.id + "/",
      description: product.cnDescription!,
      history: cnHistory[product.id],
    };
  const code = key + "/" + product.id;
  const { url, description } = sourcesById.get(code)!;
  return { url, description, history: snapshot.history[code] };
}
export function getDetail(id: string): Detail {
  const product = byId.get(id)!;
  const sources = product.offers.map(({ key, alternatives }) => {
    const { description, url, history } = source(product, key);
    return {
      key,
      description,
      url,
      history: visibleHistory(history),
      alternatives: (alternatives || []).map((other) => {
        const item = byId.get(other)!;
        return { product: item, description: source(item, key).description };
      }),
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
        .map(
          (p): DirectoryProduct => ({
            id: p.id,
            name: p.name,
            image: p.image,
            ...(p.cnName && { cnName: p.cnName }),
            offers: p.offers.map(
              ({ key, price, cny, unit, member, expires }) => ({
                key,
                price,
                cny,
                unit,
                description: source(p, key).description,
                ...(expires && { expires, member: !!member }),
              })
            ),
          })
        ),
    }))
    .sort((a, b) => b.items.length - a.items.length);
  return { name, meta, groups, total: catalogue.length };
}

export function getIdea(ids: string[], market: Market) {
  const products = ids.flatMap((id) => {
    const p = byId.get(id);
    return p && inSection(p, market) ? [p] : [];
  });
  const candidates: Record<string, string[]> = swaps;
  const options: Record<string, Product[]> = {};
  const descriptions: Record<string, string> = {};
  for (const product of products) {
    options[product.id] = (candidates[product.id] || []).flatMap((id) => {
      const p = byId.get(id);
      return p && inSection(p, market) ? [p] : [];
    });
    for (const p of [product, ...options[product.id]])
      descriptions[p.id] = source(p, market).description;
  }
  return { products, meta, options, descriptions };
}

export function getAlternatives(market: Market) {
  const entries: Record<string, Alternative> = {};
  const pairs = products
    .flatMap((p) => {
      const offer = p.offers.find((o) => o.key === market);
      if (!offer?.alternatives?.length) return [];
      const other = byId.get(offer.alternatives[0])!;
      for (const product of [p, other]) {
        entries[product.id] = {
          product,
          description: source(product, market).description,
        };
      }
      return [
        {
          id: p.id,
          lower: other.id,
          difference:
            Math.round(offer.price * 100) -
            Math.round(current(other, market).price * 100),
        },
      ];
    })
    .sort((a, b) => b.difference - a.difference);
  return { market, entries, pairs, meta };
}
