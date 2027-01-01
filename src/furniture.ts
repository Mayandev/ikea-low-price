import { localQuery, readLocal } from "./localFilters";
import kinds from "../data/furniture-types.json";
import { canPreview } from "./ar";
import { current, FurnitureKind, Market, Product } from "./world";
import { productMatcher } from "./catalogSearch";
import { budgetValue } from "./planning";
import { groupSeries } from "./series";
import { fits, Space, readSpace, spaceQuery } from "./fit";

export const furnitureKinds = Object.keys(kinds) as FurnitureKind[];
const lowTypes = new Map<string, FurnitureKind>(
  furnitureKinds.map((kind) => [kinds[kind][1], kind])
);
lowTypes.set("沙发床", "sofa");

export function furnitureKind(p: Product, market: Market) {
  const offer = p.offers.find((o) => o.key === market);
  if (!offer) return;
  if (offer.family) return offer.family;
  // The Low Price collection has no explicit room assignments. Do not
  // substitute outdoor furniture, covers or parts for indoor furniture.
  const desc = market === "cn" ? p.cnDescription : offer.description;
  const details = [desc, p.type, p.deType].join(" ");
  if (
    /户外|室外|桌腿|椅垫|桌面板|outdoor|außen|draußen|cover for|table top|chair pad/i.test(
      details
    )
  )
    return;
  if (["FEJAN", "TÄRNÖ", "JOLPEN", "GRILLSKÄR"].includes(p.name)) return;
  if (
    p.label === "桌子" &&
    /换衣桌|儿童桌|changing table|children.s table|Wickeltisch|Kindertisch/i.test(
      details
    )
  )
    return;
  if (
    p.label === "椅子" &&
    /high ?chair|junior chair|child.*chair|Kinderstuhl|高脚|婴儿|儿童/i.test(
      details
    )
  )
    return;
  if (
    p.label === "床与床架" &&
    /bed canopy|bedroom furniture|Federholzrahmen|床篷|床板架/i.test(details)
  )
    return;
  if (p.label === "窗帘" && /curtain rod|Gardinenstange|窗帘杆/i.test(details))
    return;
  return lowTypes.get(p.label);
}

export const rooms = [
  "living",
  "bedroom",
  "work",
  "dining",
  "storage",
  "decor",
] as const;
export type Room = typeof rooms[number];
const alsoIn: Partial<Record<Room, FurnitureKind[]>> = {
  storage: ["bookcase", "dresser", "wardrobe", "tv"],
  living: ["floorlight", "bookcase", "rug", "plant", "art", "curtain"],
  bedroom: ["rug", "curtain", "tablelight", "art"],
  work: ["shelf", "plant", "tablelight"],
  dining: ["cabinet", "art", "plant"],
};
export const roomTypes = (room: Room | "all") =>
  furnitureKinds.filter(
    (key) =>
      room === "all" || kinds[key][2] === room || alsoIn[room]?.includes(key)
  );
export const roomFor = (kind: FurnitureKind) => kinds[kind][2] as Room;
export const kindLabel = (kind: FurnitureKind) => kinds[kind][1];

const roomAnchors: Record<Room, FurnitureKind> = {
  living: "sofa",
  bedroom: "bed",
  work: "desk",
  dining: "table",
  storage: "bookcase",
  decor: "floorlight",
};

// A low-priced accessory should never set the advertised starting price of
// a room. Link to an actual, unconditional local offer in the named category.
export function roomStartingPrice(
  items: Product[],
  market: Market,
  room: Room | "all"
) {
  if (room === "all") return;
  const anchor = roomAnchors[room];
  let best: Product | undefined;
  for (const p of items) {
    if (furnitureKind(p, market) !== anchor) continue;
    const o = current(p, market);
    if (o.member || o.expires || o.unit) continue;
    const description = [
      p.name,
      market === "cn" ? p.cnDescription : o.description,
      p.type,
      p.deType,
    ].join(" ");
    if (
      /儿童|婴儿|童床|children.s|babybett|kinderbett|junior|\b(cot|crib|toddler|kids|SNIGLAR)\b/i.test(
        description
      )
    )
      continue;
    if (!best || o.price < current(best, market).price) best = p;
  }
  if (best)
    return { kind: anchor, product: best, offer: current(best, market) };
}

export const signals = ["fresh", "bestseller", "lower", "low"] as const;
export type SignalFilter = typeof signals[number];
export function hasSignal(p: Product, market: Market, signal: SignalFilter) {
  const offer = current(p, market);
  if (signal === "low") return !offer.family;
  if (signal === "lower") return Boolean(offer.lower || offer.drop);
  return !!offer[signal];
}
export const orders = ["featured", "ascending", "descending"] as const;
export type FurnitureFilter = {
  room: Room | "all";
  kind?: FurnitureKind;
  signal?: SignalFilter;
  preview?: boolean;
  q?: string;
  max?: number;
  space?: Space;
  sort: typeof orders[number];
};

// Keep the first page useful without a filter. Rotate through types, giving
// the first slot of each to a local model, then the next series in turn.
export function arrangeCatalog(items: Product[], market: Market) {
  const buckets = new Map<FurnitureKind, Product[]>();
  const result: Product[] = [];
  for (const p of items) {
    const kind = furnitureKind(p, market);
    if (!kind) continue;
    if (!buckets.has(kind)) buckets.set(kind, []);
    buckets.get(kind)!.push(p);
  }
  const priority: FurnitureKind[] = [
    "sofa",
    "desk",
    "bed",
    "wardrobe",
    "table",
    "office",
    "bookcase",
    "armchair",
    "coffee",
    "night",
    "chair",
    "shelf",
    "floorlight",
    "plant",
    "rug",
    "dresser",
    "side",
    "cabinet",
    "tv",
    "tablelight",
    "desklight",
    "mattress",
    "curtain",
    "art",
  ];
  for (const products of buckets.values()) {
    const score = (p: Product) => {
      const offer = current(p, market);
      const mainSofa =
        furnitureKind(p, market) === "sofa" &&
        p.size &&
        p.size.w >= 125 &&
        p.label === "沙发";
      return (
        Number(canPreview(p)) * 10 +
        Number(!!mainSofa) * 4 +
        Number(!!offer.bestseller) * 3 +
        Number(!!offer.fresh) * 2 +
        Number(!!offer.lower) -
        Number(!!offer.member || !!offer.expires) * 4
      );
    };
    products.sort(
      (a, b) =>
        score(b) - score(a) ||
        current(a, market).price - current(b, market).price
    );
  }
  const length = Math.max(0, ...Array.from(buckets.values(), (p) => p.length));
  for (let i = 0; i < length; i++) {
    for (const type of priority) {
      const p = buckets.get(type)?.[i];
      if (p) result.push(p);
    }
  }
  return result;
}

export function browseFurniture(
  items: Product[],
  market: Market,
  f: FurnitureFilter
) {
  const match = productMatcher(f.q || "", market);
  const kinds = roomTypes(f.room);
  const local = items.filter((p) => {
    const type = furnitureKind(p, market);
    return (
      type &&
      kinds.includes(type) &&
      (!f.kind || type === f.kind) &&
      (!f.preview || canPreview(p)) &&
      fits(p.size, f.space) &&
      (!f.signal || hasSignal(p, market, f.signal)) &&
      (!f.max || current(p, market).price <= f.max) &&
      match(p)
    );
  });
  if (f.sort !== "featured")
    local.sort(
      (a, b) =>
        (current(a, market).price - current(b, market).price) *
        (f.sort === "ascending" ? 1 : -1)
    );
  return { groups: groupSeries(local, market), count: local.length };
}

export const pageSize = 20;
export type CatalogState = FurnitureFilter & { limit: number };
export const initialFilters: CatalogState = {
  room: "all",
  sort: "featured",
  limit: pageSize,
};

export function readCatalog(
  query: Record<string, string | string[] | undefined>,
  market: Market,
  room: Room | "all" = "all"
): CatalogState {
  const values = readLocal(query);
  const kind = roomTypes(room).find((key) => key === values.kind);
  const limit = Number(values.limit);
  return {
    room,
    kind,
    preview: values.preview === "3d",
    signal: signals.find((key) => key === values.signal),
    sort: orders.find((key) => key === values.sort) || "featured",
    q: typeof values.q === "string" ? values.q : "",
    space: readSpace(values),
    max:
      typeof values.max === "string"
        ? budgetValue(values.max, market)
        : undefined,
    limit:
      Number.isInteger(limit) && limit >= pageSize && limit <= 5000
        ? limit
        : pageSize,
  };
}
export function catalogQuery(filters: CatalogState) {
  const { kind, signal, sort, preview, q, max, space, limit } = filters;
  return localQuery({
    kind,
    signal,
    sort: sort === "featured" ? undefined : sort,
    preview: preview ? "3d" : undefined,
    q,
    max: max ? String(max) : undefined,
    ...spaceQuery(space),
    limit: limit > pageSize ? String(limit) : undefined,
  });
}
