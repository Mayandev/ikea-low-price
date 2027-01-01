import furnitureGroups from "../data/studio-groups.json";
import modelByArticle from "../data/ar-models.json";
import modelPalette from "../data/studio-palette.json";
import { cents } from "./planning";
import { distance, swatch } from "./studioVision";
import type { Market, Product } from "./world";

export type Intent = "lounge" | "bedroom" | "work" | "dining" | "storage";
export type StudioProduct = Pick<
  Product,
  "id" | "name" | "size" | "label" | "type" | "deType"
> & {
  offers: (Pick<
    Product["offers"][number],
    "key" | "price" | "expires" | "member" | "lowPrice" | "lower"
  > & { unit?: string })[];
};
// The optional early checks can only rule out impossible branches. They
// never replace the final layout test for an accepted plan.
type PlanTest = {
  (plan: StudioPlan): boolean;
  canUse?: (piece: StudioPiece) => boolean;
  canPair?: (main: StudioPiece, second: StudioPiece) => boolean;
};
export type StudioOptions = {
  market: Market;
  budget: number;
  intent: Intent;
  palette?: string[];
  brightness?: number;
  locked?: string[]; // Article IDs
  exclude?: string[]; // Plan keys
  accept?: PlanTest;
  random?: () => number;
};
export type StudioPiece = {
  product: StudioProduct;
  model: string;
  role: StudioRole;
  price: number;
  color: string;
};
export type StudioPlan = { key: string; items: StudioPiece[]; total: number };

// Curated floor-standing models only. Separate market article numbers may
// share one rendered model. Never infer suitability from a translated label.
const groups = {
  sofa: [
    "00488821",
    "10489009",
    "40573285",
    "40595937",
    "00361493",
    "00575451",
    "10295025",
  ],
  easy: ["20588848", "30588843", "70535895"],
  office: ["10503468", "50522667", "60493546"],
  chair: [
    "00165128",
    "80217798",
    "00217797",
    "30605423",
    "90605260",
    "10605424",
    "30605258",
    "60500325",
    "10255307",
    "30651759",
    "90651756",
  ],
  stool: ["60246198", "00162380", "30184050", "30603283"],
  desk: ["90493955", "s59621917"],
  table: ["20487217", "80165129", "s29420393", "s39420401"],
  side: [
    "80576319",
    "20569977",
    "00610807",
    "60637074",
    "20247128",
    "80556062",
    "30597164",
  ],
  bookcase: ["10483880", "20178592"],
  shelf: [
    "50654356",
    "30428326",
    "50481172",
    "20307867",
    "50646658",
    "70471092",
    "30483073",
    "60168529",
  ],
  cabinet: ["70483882", "30569095", "40553616", "10502992"],
  drawer: ["10326178", "00474782", "20474762", "50610800", "30637075"],
  rack: ["60179434", "40561843"],
  shoe: ["90329875", "20620061"],
  pouf: ["00629680", "50531902", "80595935"],
  cart: ["10613909", "00471222"],
  mirror: ["10257429"],
};
type Group = keyof typeof groups | keyof typeof furnitureGroups;
export type StudioRole = Exclude<
  Group,
  "office" | "easy" | "bookcase" | "shoe"
>;
const groupByModel = new Map<string, Group>();
for (const collection of [groups, furnitureGroups]) {
  for (const [group, ids] of Object.entries(collection)) {
    for (const id of ids) groupByModel.set(id, group as Group);
  }
}

function role(group: Group): StudioRole {
  if (group === "easy" || group === "office") return "chair";
  if (group === "bookcase") return "shelf";
  if (group === "shoe") return "rack";
  return group;
}

export function studioPieces(
  products: StudioProduct[],
  market: Market
): StudioPiece[] {
  const pieces: StudioPiece[] = [];
  const models: Record<string, string> = modelByArticle;
  const colors: Record<string, string> = modelPalette;
  for (const product of products) {
    const model = models[product.id];
    const group = groupByModel.get(model);
    if (!group || !colors[model]) continue;
    const local = product.offers.find((offer) => offer.key === market);
    // Use everyday prices only, as in valueRank. Never substitute a converted
    // value, temporary promotion, or loyalty price for a public local offer.
    if (!local || local.member || local.expires || local.unit) continue;
    const amount = cents(local.price);
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount / 100 !== local.price
    )
      continue;
    pieces.push({
      product,
      model,
      role: role(group),
      price: local.price,
      color: colors[model],
    });
  }
  return pieces;
}

// The first two slots must work together even on the smallest budget.
// The optional third adds a distinct function. Weights favour e.g. a desk
// over a small multipurpose table and a desk chair over a folding chair.
type Slot = Partial<Record<Group, number>>;
const slots: Record<Intent, [Slot, Slot, Slot]> = {
  lounge: [
    { sofa: 5, easy: 4.25, chair: 1.5, stool: 1 },
    { coffee: 2.2, side: 2, cart: 1 },
    { lamp: 2.1, bookcase: 2, tv: 1.9, cabinet: 1.7, shelf: 1.6, pouf: 1 },
  ],
  bedroom: [
    { bed: 5 },
    { night: 3, side: 1.8 },
    { wardrobe: 2.4, drawer: 2.1, lamp: 2 },
  ],
  work: [
    { desk: 4 },
    { office: 3, chair: 1.8, stool: 1 },
    { drawer: 2, bookcase: 2, lamp: 1.8, shelf: 1.7, cart: 1 },
  ],
  dining: [
    { table: 4 },
    { chair: 3, stool: 2 },
    { cabinet: 2, cart: 1.8, shelf: 1 },
  ],
  storage: [
    { wardrobe: 3, rack: 2.6, bookcase: 3, cabinet: 3, shelf: 2.7 },
    { drawer: 2, cart: 1.8, shoe: 1.8 },
    { mirror: 1.8, pouf: 1.5, stool: 1.5 },
  ],
};

function roomMatch({ palette = [], brightness = 0.5 }: StudioOptions) {
  const swatches = palette
    .filter((value) => /^#[a-f\d]{6}$/i.test(value))
    .map(swatch);
  const light = brightness >= 0 && brightness <= 1 ? brightness : 0.5;
  return (piece: StudioPiece) => {
    const finish = swatch(piece.color);
    // Use the same OKLab distance as photo clustering. Gently favour
    // lighter finishes for dim rooms.
    const similarity = swatches.reduce(
      (best, sample) => Math.max(best, 1 - Math.sqrt(distance(finish, sample))),
      0
    );
    return similarity + (0.5 - light) * (finish.l - 0.5);
  };
}

// The Worker can check shared article order using the exact same slot
// rules, without bundling our catalog or planner into the Worker.
export function roomSlots(model: string, name: string) {
  const group = groupByModel.get(model);
  if (!group || name === "FEJAN" || name === "TÄRNÖ") return {};
  return Object.fromEntries(
    Object.entries(slots).flatMap(([intent, parts]) => {
      const index = parts.findIndex((part) => !!part[group]);
      return index < 0 ? [] : [[intent, index] as const];
    })
  );
}

function choices(products: StudioProduct[], market: Market, intent: Intent) {
  const pieces = studioPieces(products, market).filter(
    ({ product }) => product.name !== "FEJAN" && product.name !== "TÄRNÖ"
  );
  return slots[intent].map((slot) =>
    pieces.filter((piece) => slot[groupByModel.get(piece.model)!])
  );
}

// With dozens of choices per slot, materializing every triple can freeze a
// phone. Visit the most promising branches first and discard one as soon as
// its cheapest completion is too expensive or its top score cannot win.
function bestPlan(
  parts: StudioPiece[][],
  locked: string[],
  score: (piece: StudioPiece, slot: number) => number,
  cap: number,
  seen: Set<string>,
  accept?: StudioOptions["accept"]
) {
  const pins = new Set(locked);
  const slots = parts.map((parts, index) => {
    const pinned = parts.filter((p) => pins.has(p.product.id));
    if (pinned.length > 1) return [];
    if (pinned.length) pins.delete(pinned[0].product.id);
    const available = pinned.length ? pinned : parts;
    // Apply this after generating the batch's random scores. Removing a piece
    // at this point must not change the seed sequence or unlock a pinned item.
    const feasible = accept?.canUse
      ? available.filter(accept.canUse)
      : available;
    const list: { piece?: StudioPiece; score: number; cost: number }[] =
      feasible.map((piece) => ({
        piece,
        score: score(piece, index),
        cost: cents(piece.price),
      }));
    if (index === 2 && !pinned.length) list.push({ score: 0, cost: 0 });
    return list.sort((a, b) => b.score - a.score);
  });
  if (pins.size || slots.some((slot) => !slot.length)) return;
  const cheapest = slots.map((slot) =>
    Math.min(...slot.map((entry) => entry.cost))
  );
  const required = [cheapest[1] + cheapest[2], cheapest[2], 0];
  const maximum = [slots[1][0].score + slots[2][0].score, slots[2][0].score, 0];
  let best: StudioPlan | undefined;
  let high = -Infinity;
  const items: StudioPiece[] = [];
  function visit(index: number, rank: number, amount: number) {
    for (const entry of slots[index]) {
      const value = rank + entry.score;
      if (value + maximum[index] <= high) break;
      const cost = amount + entry.cost;
      if (cost + required[index] > cap) continue;
      const { piece } = entry;
      if (piece) {
        if (index === 1 && accept?.canPair && !accept.canPair(items[0], piece))
          continue;
        if (items.some((item) => item.product.name === piece.product.name))
          continue;
        items.push(piece);
      }
      if (index === 2) {
        const key = items
          .map((item) => item.product.id)
          .sort()
          .join("+");
        if (!seen.has(key)) {
          const plan = { key, items: items.slice(), total: cost / 100 };
          if (!accept || accept(plan)) {
            high = value;
            best = plan;
          }
        }
      } else visit(index + 1, value, cost);
      if (piece) items.pop();
    }
  }
  visit(0, 0, 0);
  return best;
}
const affordability = (piece: StudioPiece) => -cents(piece.price);

// Rebuild only an exact, currently available combination of public article
// numbers. Prices, sizes and model paths always come from the local catalog.
export function restorePlan(
  products: StudioProduct[],
  market: Market,
  intent: Intent,
  ids: string[]
) {
  if (ids.length < 2 || ids.length > 3 || new Set(ids).size !== ids.length)
    return;
  const parts = choices(products, market, intent).map((slot, index) =>
    slot.filter((item) => item.product.id === ids[index])
  );
  return bestPlan(parts, ids, affordability, Infinity, new Set());
}

export function studioMinimum(
  products: StudioProduct[],
  market: Market,
  intent: Intent,
  { locked = [], accept }: Pick<StudioOptions, "locked" | "accept"> = {}
): number | undefined {
  return bestPlan(
    choices(products, market, intent),
    locked,
    affordability,
    Infinity,
    new Set(),
    accept
  )?.total;
}

// A local selection may expire independently of the low-price collection.
// Hide an empty room type, but keep it available if only the visitor's
// current dimensions or budget prevent a match.
export function availableIntents(products: StudioProduct[], market: Market) {
  return (Object.keys(slots) as Intent[]).filter((intent) =>
    studioMinimum(products, market, intent)
  );
}

// An item page may start a set only when the exact local SKU fits a
// complete arrangement. Try its primary use first, then compatible roles.
export function studioStarter(
  products: StudioProduct[],
  market: Market,
  id: string,
  accept: NonNullable<StudioOptions["accept"]>
) {
  const p = products.find((p) => p.id === id);
  if (!p?.size) return;
  const piece = studioPieces([p], market)[0];
  if (!piece) return;
  const group = groupByModel.get(piece.model)!;
  const allowed = (Object.keys(slots) as Intent[])
    .flatMap((intent) =>
      slots[intent].flatMap((slot, index) =>
        slot[group] ? [{ intent, index, weight: slot[group]! }] : []
      )
    )
    .sort((a, b) => a.index - b.index || b.weight - a.weight);
  for (const { intent } of allowed) {
    // Start at the smallest example budget that fits two sets of three
    // layouts. A visitor's explicit budget is always respected thereafter.
    const parts = choices(products, market, intent);
    const prices: number[] = [];
    const seen = new Set<string>();
    while (prices.length < 6) {
      const next = bestPlan(parts, [id], affordability, Infinity, seen, accept);
      if (!next) break;
      prices.push(next.total);
      seen.add(next.key);
    }
    if (prices.length)
      return {
        id,
        name: p.name,
        intent,
        minimum: prices[0],
        example: prices[prices.length - 1],
      };
  }
}

export function studioPlans(
  products: StudioProduct[],
  options: StudioOptions
): StudioPlan[] {
  const {
    market,
    intent,
    locked = [],
    exclude = [],
    random = Math.random,
  } = options;
  const cap = cents(options.budget);
  if (!Number.isSafeInteger(cap) || cap <= 0 || cap / 100 > options.budget)
    return [];
  const parts = choices(products, market, intent);
  const match = roomMatch(options);
  // Keep one random draw per piece for the entire batch. A photo makes
  // matching its palette more important than the random variation.
  const jitter = options.palette?.length ? 0.04 : 0.65;
  const scores = new Map(
    parts.flat().map((p) => [p, { match: match(p), noise: random() * jitter }])
  );
  const seen = new Set(exclude);
  const plans: StudioPlan[] = [];
  const score = (item: StudioPiece, index: number) => {
    const base = slots[intent][index][groupByModel.get(item.model)!]!;
    const { match, noise } = scores.get(item)!;
    let rank = base + match * (index === 0 ? 1.5 : 0.75) + noise;
    if (!locked.includes(item.product.id)) {
      for (const plan of plans) {
        if (plan.items.some((p) => p.product.id === item.product.id))
          rank -= 1.9;
        else if (plan.items.some((p) => p.product.name === item.product.name))
          rank -= 1.1;
      }
    }
    return rank;
  };
  while (plans.length < 3) {
    const next = bestPlan(parts, locked, score, cap, seen, options.accept);
    if (!next) break;
    seen.add(next.key);
    plans.push(next);
  }
  return plans;
}
