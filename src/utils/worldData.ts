// Server only. Ship a small initial list in the HTML and fetch the searchable index separately.
import { catalogPages } from "../../scripts/arCatalog";
import palette from "../../data/studio-palette.json";
import models from "../../data/ar-models.json";
import { summarizeHistory } from "../history";
import { canPreview } from "../ar";
import { studioStarter } from "../studioPlans";
import { arrange, sampleRoom } from "../studioRoom";
import { furniturePages } from "../../scripts/furnitureCatalog";
import {
  furnitureKind,
  arrangeCatalog,
  Room,
  rooms,
  roomTypes,
} from "../furniture";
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
  marketKeys,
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
          .map(
            ({
              key,
              unit,
              price,
              cny,
              member,
              expires,
              family,
              checked,
              lower,
            }) => ({
              key,
              unit,
              price,
              cny,
              ...(family && { family, checked }),
              ...(lower && { lower }),
              ...(member && { member }),
              ...(expires && { expires }),
            })
          ),
      })),
  };
}

export const furnitureRoutes = furniturePages(products) as {
  path: string;
  market: Market;
  room: Room | "all";
}[];
const roomLinks = Object.fromEntries(
  marketKeys.map((key) => [
    key,
    rooms.filter((room) =>
      furnitureRoutes.some((r) => r.market === key && r.room === room)
    ),
  ])
) as Record<Market, Room[]>;

export function getStudioCatalog() {
  // The planner uses its own local renders. Keep images, histories, and
  // off-market descriptions out of the planner's initial JSON.
  const names: Record<string, string> = models;
  return {
    meta,
    roomLinks,
    items: products
      .filter(canPreview)
      .filter((p) => Object.prototype.hasOwnProperty.call(palette, names[p.id]))
      .map(({ id, name, size, label, type, deType, offers }) => ({
        id,
        name,
        size,
        label,
        type,
        deType,
        offers: offers
          .filter((o) => !o.member && !o.expires)
          .map(({ key, price }) => ({ key, price })),
      }))
      .filter((p) => p.offers.length),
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
      (budget || !isMarket(region) || !current(p, region).family) &&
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
  image: string;
  description: string;
  url: string;
  popularity?: Signal;
};
const snapshot: {
  entries: Record<Market, Source[]>;
  china: { products: Omit<Source, "url">[] };
  history: Record<string, Observation[]>;
  furniture: Partial<Record<Market, { items: Source[] }>>;
} = read("data/.feed/display.json");
const sourcesById = new Map<string, Source>();
for (const [key, rows] of Object.entries(snapshot.entries)) {
  for (const row of rows) sourcesById.set(key + "/" + row.id, row);
}
for (const [key, shelf] of Object.entries(snapshot.furniture)) {
  for (const row of shelf.items) sourcesById.set(key + "/" + row.id, row);
}
function source(product: Product, key: Market) {
  if (key === "cn" && !sourcesById.has("cn/" + product.id))
    return {
      url: "https://www.ikea.cn/cn/zh/p/" + product.id + "/",
      description: product.cnDescription!,
      history: snapshot.history["cn/" + product.id],
    };
  const code = key + "/" + product.id;
  const { url, description } = sourcesById.get(code)!;
  return { url, description, history: snapshot.history[code] };
}
// A per-market index avoids sorting the entire catalogue for every
// localized detail page. First show the same type, then its department.
const relatedItems = new Map<string, Product[]>();
for (const p of products) {
  for (const offer of p.offers) {
    for (const bucket of [p.category, p.category + "/" + p.label]) {
      const key = offer.key + "/" + bucket;
      if (!relatedItems.has(key)) relatedItems.set(key, []);
      relatedItems.get(key)!.push(p);
    }
  }
}
// Computing a valid starting configuration is independent of page language.
// Persist only the link in the product page, never the planner's catalog.
const studioLinks = new Map<string, string | undefined>();
function studioLink(product: Product, market: Market) {
  if (!canPreview(product)) return;
  const key = market + "/" + product.id;
  if (!studioLinks.has(key)) {
    const entry = studioStarter(
      products,
      market,
      product.id,
      (plan) => !!arrange(sampleRoom, plan)
    );
    studioLinks.set(
      key,
      entry &&
        "/room-studio?market=" +
          market +
          "&intent=" +
          entry.intent +
          "&item=" +
          entry.id
    );
  }
  return studioLinks.get(key);
}

export function getDetail(id: string): Detail {
  const product = byId.get(id)!;
  const sources = product.offers.map(({ key, alternatives }) => {
    const { description, url, history } = source(product, key);
    const studio = studioLink(product, key);
    return {
      key,
      ...(studio && { studio }),
      description,
      url,
      history: summarizeHistory(history),
      alternatives: (alternatives || []).map((other) => {
        const item = byId.get(other)!;
        return { product: item, description: source(item, key).description };
      }),
    };
  });
  const related = Array.from(
    new Set(
      product.offers.flatMap(({ key }) => {
        const base = key + "/" + product.category;
        const selected = new Set<Product>();
        for (const bucket of [base + "/" + product.label, base]) {
          for (const p of relatedItems.get(bucket) || []) {
            if (selected.size >= 4) break;
            if (p.id !== id) selected.add(p);
          }
        }
        return Array.from(selected);
      })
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
  const bySku = new Map(
    [...raw, ...(snapshot.furniture[market]?.items || [])].map((p) => [p.id, p])
  );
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

// The furniture page is self-contained. No raw price observations, foreign
// quotations or secondary offers are needed for local filtering.
export function getFurniture(market: Market, room: Room | "all") {
  const types = roomTypes(room);
  const items: Product[] = [];
  for (const p of products) {
    const offer = p.offers.find((o) => o.key === market);
    const kind = furnitureKind(p, market);
    if (!offer || !kind || !types.includes(kind)) continue;
    const { alternatives, ...local } = offer;
    const { cnName, cnDescription, ...base } = p;
    const localImage = sourcesById.get(market + "/" + p.id)?.image;
    items.push({
      ...base,
      ...(offer.family &&
        localImage &&
        !base.image.startsWith("/") && {
          image: localImage.replace("?f=xxs", "?f=xs"),
        }),
      offers: [local],
      ...(market === "cn" && cnName && { cnName, cnDescription }),
    });
  }
  return {
    market,
    room,
    meta,
    roomLinks,
    items: arrangeCatalog(items, market),
  };
}
