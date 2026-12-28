import levels from "../data/budgets.json";
import { budgets } from "../scripts/budgets";
import type { Department, Market } from "./world";

export { levels };
export type Budget = {
  market: Market;
  max: number;
  department: Department | "all";
  path: string;
  slug: string;
};
export const collections = budgets as Budget[];

export function collection(market: Market, max: number, department: string) {
  const matches = collections.filter(
    (b) => b.market === market && b.max === max
  );
  return matches.find((b) => b.department === department) || matches[0];
}

// This value can arrive from a shared URL, bypassing native input validation.
export function readMax(value: unknown, market: Market) {
  if (typeof value !== "string" || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value))
    return 0;
  const amount = Number(value);
  if (market === "jp" && !Number.isInteger(amount)) return 0;
  return amount;
}
