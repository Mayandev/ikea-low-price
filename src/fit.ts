import { localQuery } from "./localFilters";
import type { Market } from "./world";

export const axes = ["w", "d", "h"] as const;
export type Axis = typeof axes[number];
export type Size = Record<Axis, number>;
export type Space = Partial<Size>;

// All comparisons use centimetres to the nearest millimetre. Reject a malformed
// combination as a whole instead of silently dropping one of its limits.
export function readSpace(values: Record<string, unknown>): Space | undefined {
  const space: Space = {};
  for (const axis of axes) {
    const value = values[axis];
    if (value === undefined || value === "") continue;
    if (typeof value !== "string") return;
    const raw = value.normalize("NFKC").trim().replace(",", ".");
    if (!/^(?:\d{1,4}(?:\.\d)?|\.\d)$/.test(raw) || Number(raw) <= 0) return;
    space[axis] = Number(raw);
  }
  return Object.keys(space).length ? space : undefined;
}

export function spaceQuery(space?: Space) {
  const query: Record<string, string> = {};
  for (const axis of axes) {
    if (space?.[axis] !== undefined) query[axis] = String(space[axis]);
  }
  return query;
}

export function productHref(id: string, market?: Market, space?: Space) {
  const path = "/product/" + id;
  if (!market) return path;
  return (
    path +
    "?" +
    new URLSearchParams(localQuery({ market, ...spaceQuery(space) }))
  );
}

// Measurements are for the assembled item in its listed orientation.
// Neither missing product measurements nor a rotated footprint imply a fit.
export function fits(size: Size | undefined, space?: Space): boolean {
  if (!space) return true;
  if (!size) return false;
  return axes.every((axis) => {
    const max = space[axis];
    return max === undefined || size[axis] <= max;
  });
}

export function clearance(limit: number, actual: number) {
  return (Math.round(limit * 10) - Math.round(actual * 10)) / 10;
}
