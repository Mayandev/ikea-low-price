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
  offers: Pick<
    Product["offers"][number],
    "key" | "price" | "expires" | "member"
  >[];
};
export type StudioOptions = {
  market: Market;
  budget: number;
  intent: Intent;
  palette?: string[];
  brightness?: number;
  locked?: string[]; // Article IDs
  exclude?: string[]; // Plan keys
  accept?: (plan: StudioPlan) => boolean;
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
    if (!local || local.member || local.expires) continue;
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

function choices(products: StudioProduct[], market: Market, intent: Intent) {
  const pieces = studioPieces(products, market).filter(
    ({ product }) => product.name !== "FEJAN" && product.name !== "TÄRNÖ"
  );
  return slots[intent].map((slot) =>
    pieces.filter((piece) => slot[groupByModel.get(piece.model)!])
  );
}

// Generate both pairs and extended sets for the minimum and the picker.
// A pinned item may itself occupy the optional third slot.
function* combinations(
  [first, second, extra]: StudioPiece[][],
  locked: string[],
  cap = Infinity
): Generator<StudioPlan> {
  // A pin applies to exactly one slot. Prune the entire branch before
  // building thousands of combinations with an incompatible main item.
  const pinned = new Set(locked);
  for (const slot of [first, second, extra]) {
    const selected = slot.filter((item) => pinned.has(item.product.id));
    if (selected.length > 1) return;
    if (selected.length) {
      if (slot === first) first = selected;
      else if (slot === second) second = selected;
      else extra = selected;
      pinned.delete(selected[0].product.id);
    }
  }
  if (pinned.size) return;
  const additions =
    extra.length === 1 && locked.includes(extra[0].product.id)
      ? extra
      : [undefined, ...extra];
  for (const a of first) {
    for (const b of second) {
      if (a.product.name === b.product.name) continue;
      const pair = cents(a.price) + cents(b.price);
      if (pair > cap) continue;
      for (const c of additions) {
        if (
          c &&
          (c.product.name === a.product.name ||
            c.product.name === b.product.name)
        )
          continue;
        const amount = pair + (c ? cents(c.price) : 0);
        if (amount > cap) continue;
        const items = c ? [a, b, c] : [a, b];
        const ids = items.map((item) => item.product.id);
        yield { key: ids.sort().join("+"), items, total: amount / 100 };
      }
    }
  }
}

export function studioMinimum(
  products: StudioProduct[],
  market: Market,
  intent: Intent,
  { locked = [], accept }: Pick<StudioOptions, "locked" | "accept"> = {}
): number | undefined {
  const [first, second, extra] = choices(products, market, intent);
  // Without pins or room restrictions a third piece can only raise the cost.
  const parts = [first, second, locked.length || accept ? extra : []];
  let minimum = Infinity;
  for (const plan of combinations(parts, locked)) {
    if (plan.total < minimum && (!accept || accept(plan))) minimum = plan.total;
  }
  return Number.isFinite(minimum) ? minimum : undefined;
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
    const sorted = Array.from(
      combinations(choices(products, market, intent), [id])
    ).sort((a, b) => a.total - b.total);
    const prices: number[] = [];
    for (const plan of sorted) {
      if (!accept(plan)) continue;
      prices.push(plan.total);
      if (prices.length === 6) break;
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
  const matches = new Map(parts.flat().map((piece) => [piece, match(piece)]));
  // With a photo, let the finish decide between close colour variants.
  // Shuffling still excludes all previously shown sets.
  const jitter = options.palette?.length ? 0.04 : 0.65;
  const seen = new Set(exclude);
  const candidates: { plan: StudioPlan; score: number }[] = [];

  for (const plan of combinations(parts, locked, cap)) {
    if (seen.has(plan.key)) continue;
    seen.add(plan.key);
    const score = plan.items.reduce((sum, item, i) => {
      const weight = slots[intent][i][groupByModel.get(item.model)!]!;
      return sum + weight + matches.get(item)! * (i === 0 ? 1.5 : 0.75);
    }, 0);
    candidates.push({ plan, score: score + random() * jitter });
  }

  // Diversify the next choice after each pick. Keep the option to reuse a
  // family when a small market offers only one table or the user locked it.
  const plans: StudioPlan[] = [];
  while (plans.length < 3 && candidates.length) {
    // Check physical layout lazily, usually just once per recommendation.
    candidates.sort((a, b) => b.score - a.score);
    const index = candidates.findIndex(
      ({ plan }) => !options.accept || options.accept(plan)
    );
    if (index < 0) break;
    const best = candidates[index];
    candidates.splice(0, index + 1);
    plans.push(best.plan);
    for (const candidate of candidates) {
      for (const item of candidate.plan.items) {
        if (locked.includes(item.product.id)) continue;
        if (best.plan.items.some((p) => p.product.id === item.product.id))
          candidate.score -= 1.9;
        else if (
          best.plan.items.some((p) => p.product.name === item.product.name)
        )
          candidate.score -= 1.1;
      }
    }
  }
  return plans;
}
