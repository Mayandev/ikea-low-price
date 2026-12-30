// Server only. Ship a small initial list in the HTML and fetch the searchable index separately.
import { catalogPages } from "../../scripts/arCatalog";
import palette from "../../data/studio-palette.json";
import models from "../../data/ar-models.json";
import { summarizeHistory } from "../history";
import { canPreview } from "../ar";
import { groupSeries } from "../series";
import { buildValueRanks } from "../valueRank";
import { List, Signal, officialPicks } from "../rankings";
import swaps from "../../data/idea-swaps.json";
import type { DirectoryProduct } from "@/directory";
import type { Budget } from "@/budget";
import fs from "fs";
import path from "path";
import {
  Alternative,
  isMarket,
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

export type CatalogRoute = {
  market: Market;
  type: string;
  page: number;
  path: string;
};
export const arRoutes: CatalogRoute[] = catalogPages(products, models);

// Include the modeled subset only. Region switching and fit checks work
// without another index request or the full offer histories.
export function getArCatalog(market?: Market) {
  return {
    meta,
    items: products
      .filter(canPreview)
      .filter((p) => !market || inSection(p, market))
      .map((p) => ({
        id: p.id,
        name: p.name,
        label: p.label,
        category: p.category,
        size: p.size,
        type: p.type,
        deType: p.deType,
        image: p.image,
        ...(p.cnName && { cnName: p.cnName }),
        ...(p.cnDescription && { cnDescription: p.cnDescription }),
        offers: p.offers
          .filter((o) => !market || o.key === market)
          .map(({ key, unit, price, cny, member, expires }) => ({
            key,
            unit,
            price,
            cny,
            ...(member && { member }),
            ...(expires && { expires }),
          })),
      })),
  };
}

export function getStudioCatalog() {
  const { items, meta } = getArCatalog();
  const names: Record<string, string> = models;
  return {
    meta,
    items: items.filter((p) =>
      Object.prototype.hasOwnProperty.call(palette, names[p.id])
    ),
  };
}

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
  // Render exactly the same covers and swatches before the index arrives.
  // Initial covers are also the visible entries in the budget ItemList.
  const groups = isMarket(region)
    ? groupSeries(list, region).slice(0, perPage)
    : undefined;
  return {
    section,
    meta,
    ...(budget && { budget }),
    initial: groups ? groups.map(([cover]) => cover) : list.slice(0, perPage),
    ...(groups && { variants: groups.flatMap((group) => group.slice(1)) }),
    total: list.length,
  };
}

type Source = {
  id: string;
  description: string;
  url: string;
  popularity?: Signal;
};
const snapshot: {
  entries: Record<Market, Source[]>;
  china: { products: Omit<Source, "url">[] };
  history: Record<string, Observation[]>;
} = read("data/.feed/display.json");
const sourcesById = new Map<string, Source>();
for (const [key, rows] of Object.entries(snapshot.entries)) {
  for (const row of rows) sourcesById.set(key + "/" + row.id, row);
}
function source(product: Product, key: Market) {
  if (key === "cn")
    return {
      url: "https://www.ikea.cn/cn/zh/p/" + product.id + "/",
      description: product.cnDescription!,
      history: snapshot.history["cn/" + product.id],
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
      history: summarizeHistory(history),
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

// Ship only the selected local offer. Full price logs stay on the detail page.
export function getRankings(market: Market, kind: List) {
  const raw =
    market === "cn" ? snapshot.china.products : snapshot.entries[market];
  const bySku = new Map(raw.map((p) => [p.id, p]));
  const local: Alternative[] = products.flatMap((p) => {
    const offer = p.offers.find((o) => o.key === market);
    if (!offer) return [];
    return [
      {
        product: { ...p, offers: [offer] },
        description: bySku.get(p.id)!.description,
      },
    ];
  });
  const base = { market, meta };
  if (kind === "value") {
    return { ...base, kind, rows: buildValueRanks(local, market) } as const;
  }
  const picks = officialPicks(
    local.flatMap((entry) => {
      const signal = bySku.get(entry.product.id)?.popularity;
      return signal ? [{ ...entry, signal }] : [];
    }),
    market
  );
  // Releases without official signals still have a usable, clearly unranked shelf.
  return {
    ...base,
    kind,
    rows: picks,
    fallback: picks.length ? [] : local.slice(0, 8),
  } as const;
}
