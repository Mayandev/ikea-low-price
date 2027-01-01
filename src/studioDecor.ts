import { cents } from "./planning";
import { restorePlan, StudioProduct, StudioPlan, Intent } from "./studioPlans";
import { arrange, sampleRoom } from "./studioRoom";
import type { FurnitureKind, Market, Product } from "./world";

export const decorKinds = [
  "rug",
  "curtain",
  "tablelight",
  "plant",
  "art",
] as const;
export type DecorKind = typeof decorKinds[number];
export type Accent = {
  id: string;
  kind: DecorKind;
  name: string;
  image: string;
  price: number;
  lower?: true;
  lowPrice?: true;
};
export type Accents = Partial<Record<DecorKind, Accent>>;

// Share the photo and name between markets, never the price. Do not use
// promotional, members-only, or ambiguous quantity offers in a room total.
export function decorCatalog(products: Product[]) {
  return products.flatMap(({ id, name, image, offers }) => {
    const local = offers.flatMap((o) => {
      if (
        !o.family ||
        !(decorKinds as readonly FurnitureKind[]).includes(o.family) ||
        o.member ||
        o.expires ||
        o.unit ||
        !(o.price > 0) ||
        !Number.isSafeInteger(cents(o.price)) ||
        cents(o.price) / 100 !== o.price
      )
        return [];
      return [
        {
          market: o.key,
          kind: o.family as DecorKind,
          price: o.price,
          ...(o.lower && { lower: true as const }),
          ...(o.lowPrice && { lowPrice: true as const }),
        },
      ];
    });
    return local.length ? [{ id, name, image, local }] : [];
  });
}
export type DecorCatalog = ReturnType<typeof decorCatalog>;

export function localDecor(products: DecorCatalog, market: Market): Accent[] {
  return products
    .flatMap(({ id, name, image, local }) => {
      const quote = local.find((offer) => offer.market === market);
      return quote ? [{ id, name, image, ...quote }] : [];
    })
    .sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
}
export function additions(items: Accents = {}) {
  return decorKinds.flatMap((kind) => (items[kind] ? [items[kind]!] : []));
}
export function roomTotal(plan: StudioPlan, items?: Accents) {
  return (
    additions(items).reduce(
      (sum, row) => sum + cents(row.price),
      cents(plan.total)
    ) / 100
  );
}
export function availableDecor(
  items: Accent[],
  kind: DecorKind,
  selected: Accents,
  budget: number,
  plan: StudioPlan,
  round: number
) {
  const limit =
    cents(budget) -
    cents(roomTotal(plan, selected)) +
    cents(selected[kind]?.price || 0);
  const eligible = items.filter(
    (p) => p.kind === kind && cents(p.price) <= limit
  );
  if (!eligible.length) return;
  // Start each layout with a different affordable option. Cycle through the
  // remaining local variants, keeping the existing choice until replaced.
  const index = eligible.findIndex((p) => p.id === selected[kind]?.id);
  if (index >= 0)
    return eligible.length > 1
      ? eligible[(index + 1) % eligible.length]
      : undefined;
  let seed = 0;
  for (const c of plan.key) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  return eligible[
    ((seed % Math.min(6, eligible.length)) + round) % eligible.length
  ];
}
export function sharePath(
  market: Market,
  intent: Intent,
  plan: StudioPlan,
  items: Accents
) {
  return (
    "/room-studio?" +
    new URLSearchParams({
      market,
      intent,
      set: [
        ...plan.items.map((i) => i.product.id),
        ...additions(items).map((i) => i.id),
      ].join("."),
    })
  );
}
export function readSharedRoom(
  products: StudioProduct[],
  local: Accent[],
  market: Market,
  intent: Intent,
  raw: unknown
) {
  if (typeof raw !== "string" || !/^s?\d{8}(?:\.s?\d{8}){1,7}$/.test(raw))
    return;
  const ids = raw.split(".");
  if (new Set(ids).size !== ids.length) return;
  const first = ids.findIndex((id) => local.some((p) => p.id === id));
  const count = first < 0 ? ids.length : first;
  const plan = restorePlan(products, market, intent, ids.slice(0, count));
  if (!plan) return;
  const extras: Accents = {};
  for (const id of ids.slice(count)) {
    const item = local.find((p) => p.id === id);
    if (!item || extras[item.kind]) return;
    extras[item.kind] = item;
  }
  // A larger shared set may outgrow the standard sample. Use a larger
  // generic room without disclosing the sender's measurements.
  const room = [
    sampleRoom,
    { w: 460, d: 380, h: 300 },
    { w: 720, d: 620, h: 400 },
  ].find((r) => arrange(r, plan));
  if (!room) return;
  return { plan, extras, room, total: roomTotal(plan, extras) };
}
