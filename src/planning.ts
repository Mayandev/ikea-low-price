import type { Market, Product } from "./world";

// Position in a plan represents a purpose. A skipped item keeps its last
// selection so "include again" recovers the exact article, even from a link.
export type Pick = { product: Product; included: boolean };
export type Selection = Pick[];
export type Slot = { base: string; options: Product[] };
export type Plan = { picks: Selection; cents: number; count: number };
export const cents = (price: number) => Math.round(price * 100);

// Accept the number shown on a local price tag (including pasted full-width
// digits). Only remove complete groups of three in that market's notation.
export function budgetValue(input: string, market: Market) {
  let raw = input.trim().normalize("NFKC");
  if (market === "de") {
    if (/^[1-9]\d{0,2}(?:\.\d{3}){1,2}(?:,\d{0,2})?$/.test(raw))
      raw = raw.replace(/\./g, "");
  } else if (/^[1-9]\d{0,2}(?:,\d{3}){1,2}(?:\.\d{0,2})?$/.test(raw)) {
    raw = raw.replace(/,/g, "");
  }
  raw = raw.replace(",", ".");
  const valid =
    market === "jp" ? /^\d{1,9}$/ : /^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/;
  return valid.test(raw) && Number(raw) > 0 ? Number(raw) : undefined;
}

export function encode(picks: Selection) {
  return picks
    .map(({ product, included }) => (included ? "" : "-") + product.id)
    .join(",");
}

export function decode(slots: Slot[], value: unknown): Selection | undefined {
  const tokens = typeof value === "string" ? value.split(",") : [];
  if (tokens.length !== slots.length) return;
  const picks: Selection = [];
  for (const [i, { options }] of slots.entries()) {
    const token = tokens[i];
    const product = options.find((p) => p.id === token.replace(/^-/, ""));
    if (!product) return;
    picks.push({ product, included: !token.startsWith("-") });
  }
  return picks;
}

export function priceIn(product: Product, market: Market) {
  const offer = product.offers.find((o) => o.key === market);
  if (!offer)
    throw Error("Missing local price for " + product.id + " in " + market);
  return cents(offer.price);
}

// Only enumerate the handful of editorial choices for each of four purposes.
// Never re-select a skipped purpose. Dropping one requires a separate action.
export function suggestions(
  slots: Slot[],
  picks: Selection,
  market: Market,
  budget: number
) {
  const cap = cents(budget);
  const count = picks.filter((p) => p.included).length;
  const sameSize: Plan[] = [];
  let best: Plan | undefined;
  function visit(i: number, plan: Plan) {
    if (i === slots.length) {
      if (!plan.count) return;
      if (plan.count === count) sameSize.push(plan);
      if (
        !best ||
        plan.count > best.count ||
        (plan.count === best.count && plan.cents < best.cents)
      )
        best = plan;
      return;
    }
    const pick = picks[i];
    if (pick.included) {
      for (const product of slots[i].options) {
        const cost = plan.cents + priceIn(product, market);
        if (cost <= cap)
          visit(i + 1, {
            picks: [...plan.picks, { product, included: true }],
            count: plan.count + 1,
            cents: cost,
          });
      }
    }
    visit(i + 1, {
      ...plan,
      picks: [...plan.picks, { product: pick.product, included: false }],
    });
  }
  visit(0, { picks: [], count: 0, cents: 0 });
  // Start the cycle with the most visibly different alternative, then
  // visit each affordable set once before repeating the original.
  const changes = (plan: Plan) =>
    plan.picks.filter((p, i) => p.included && p.product.id !== slots[i].base)
      .length;
  sameSize.sort((a, b) => changes(b) - changes(a));
  const code = encode(picks);
  const index = sameSize.findIndex((plan) => encode(plan.picks) === code);
  const next =
    sameSize.length > (index < 0 ? 0 : 1)
      ? sameSize[(index + 1) % sameSize.length]
      : undefined;
  return {
    best: best as Plan | undefined,
    next,
    combinations: sameSize.length,
  };
}
