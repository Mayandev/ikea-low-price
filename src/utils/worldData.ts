import { arShelf, cardRow } from "../arShelf";
import { studioData } from "../studioData";
// Server only. Ship a small initial list in the HTML and fetch the searchable index separately.
import { catalogPages } from "../../scripts/arCatalog";
import models from "../../data/ar-models.json";
import { summarizeHistory } from "../history";
import { canPreview } from "../ar";
import { studioStarter } from "../studioPlans";
import { roomConstraints, sampleRoom } from "../studioRoom";
import { furniturePages } from "../../scripts/furnitureCatalog";
import {
  furnitureKind,
  roomStartingPrice,
  signals,
  hasSignal,
  pageSize,
  arrangeCatalog,
  Room,
  rooms,
  roomTypes,
} from "../furniture";
import { groupSeries } from "../series";
import { buildValueRanks } from "../valueRank";
import { List, Signal, officialPicks, rankPageSize } from "../rankings";
import swaps from "../../data/idea-swaps.json";
import { directoryProduct } from "@/directory";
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
const slices = new Map<Market, Product[]>();
function localProducts(market: Market) {
  let local = slices.get(market);
  if (!local) {
    local = read("public/browse/" + market + ".json") as Product[];
    slices.set(market, local);
  }
  return local;
}
const byId = new Map(products.map((p) => [p.id, p]));
export const productIds = Array.from(byId.keys());

export type CatalogRoute = {
  market: Market;
  type: string;
  page: number;
  path: string;
};
export const arRoutes: CatalogRoute[] = catalogPages(products, models);

// Filters fetch one local public slice on demand. All 12 cards, the
// directory heading, totals and crawlable pagination are static HTML.
export function getArCatalog(locale?: string, catalog?: CatalogRoute) {
  const market = catalog?.market || defaultMarket(locale);
  const { summary, visible } = arShelf(
    localProducts(market),
    market,
    catalog?.type,
    catalog?.page
  );
  return {
    meta,
    summary,
    cards: visible.map((p) => cardRow(p, market, locale)),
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

export function getStudioCatalog(locale?: string) {
  const market = defaultMarket(locale);
  return { meta, roomLinks, ...studioData(localProducts(market), market) };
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
  const groups = isMarket(region) ? groupSeries(list, region) : undefined;
  return {
    section,
    meta,
    ...(budget && { budget }),
    initial: groups
      ? groups.slice(0, perPage).map(([cover]) => cover)
      : list.slice(0, perPage),
    ...(groups && {
      seriesCount: groups.length,
      hasHistory: list.some((p) => current(p, region).history),
    }),
    ...(groups && {
      variants: groups.slice(0, perPage).flatMap((group) => group.slice(1)),
    }),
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
      roomConstraints(sampleRoom)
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
  const model = (models as Record<string, string>)[id];
  const card = "/social/models/" + model + ".jpg";
  return {
    product,
    meta,
    related,
    sources,
    ...(model &&
      fs.existsSync(path.join(process.cwd(), "public", card)) && {
        socialImage: card,
      }),
  };
}

export function getDepartment(name: string, locale?: string) {
  const market = defaultMarket(locale);
  const catalogue = products.filter((p) => p.category === name);
  const labels = Array.from(new Set(catalogue.map((p) => p.label)));
  const groups = labels
    .map((label) => ({
      label,
      items: catalogue
        .filter((p) => p.label === label)
        .map((p) => directoryProduct(p, market)),
    }))
    .sort((a, b) => b.items.length - a.items.length);
  return { name, meta, market, groups, total: catalogue.length };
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

// A comparison card needs only its displayed local price and terms. Keep
// the checked date for the saved-price snapshot. Do not repeat references,
// dimensions, foreign prices or history in each pair.
function comparisonEntry(
  { product: p, description }: Alternative,
  market: Market,
  reference = false
): Alternative {
  const { id, name, cnName, category, label, type, deType, image, render } = p;
  const { key, price, unit, cny, lower, lowPrice, expires, member, checked } =
    current(p, market);
  return {
    description,
    product: {
      id,
      name,
      category,
      label,
      ...(cnName && { cnName }),
      image: reference ? "" : image,
      type: reference ? "" : type,
      deType: reference ? "" : deType,
      ...(!reference && render && { render }),
      offers: [
        {
          key,
          price,
          unit,
          cny,
          ...(lower && { lower }),
          ...(lowPrice && { lowPrice }),
          ...(expires && { expires }),
          ...(member && { member }),
          ...(checked && { checked }),
        },
      ],
    },
  };
}

export function getAlternatives(market: Market) {
  const entries: Record<string, Alternative> = {};
  const pairs = products
    .flatMap((p) => {
      const offer = p.offers.find((o) => o.key === market);
      if (!offer?.alternatives?.length) return [];
      const other = byId.get(offer.alternatives[0])!;
      for (const product of [p, other]) {
        entries[product.id] = comparisonEntry(
          {
            product,
            description: source(product, market).description,
          },
          market
        );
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
    const rows = buildValueRanks(local, market).map((row) => ({
      ...row,
      entry: comparisonEntry(row.entry, market),
      other: comparisonEntry(row.other, market, true),
    }));
    return { ...base, kind, rows } as const;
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
    rows: picks.slice(0, rankPageSize),
    order: picks.map(({ product: { id, cnName }, signal }) => ({
      id,
      signal,
      ...(market !== "cn" && cnName && { cnName }),
    })),
    categories: Array.from(
      new Set(picks.map(({ product }) => product.category))
    ),
    fallback: picks.length ? [] : local.slice(0, 8),
  } as const;
}

// Calculate the complete local totals and filters at build time. Only the
// current page and its variants need to be hydrated before any interaction.
export function getFurniture(market: Market, room: Room | "all") {
  const local = localProducts(market);
  const types = roomTypes(room);
  const items = arrangeCatalog(local, market).filter((p) => {
    const kind = furnitureKind(p, market);
    return kind && types.includes(kind);
  });
  const groups = groupSeries(items, market);
  const starting = roomStartingPrice(items, market, room);
  return {
    market,
    room,
    meta,
    roomLinks,
    initial: groups.slice(0, pageSize),
    summary: {
      count: items.length,
      count3D: items.filter(canPreview).length,
      series: groups.length,
      types: types.filter((kind) =>
        items.some((p) => furnitureKind(p, market) === kind)
      ),
      available: signals.filter((s) =>
        items.some((p) => hasSignal(p, market, s))
      ),
      ...(starting && { starting }),
    },
  };
}
