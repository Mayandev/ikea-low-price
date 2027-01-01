import type { Size } from "./fit";
import type { StudioPiece, StudioPlan } from "./studioPlans";

export const sampleRoom: Size = { w: 340, d: 260, h: 250 };
export function validRoom({ w, d, h }: Size) {
  return (
    [w, d, h].every(Number.isFinite) &&
    w >= 100 &&
    w <= 1500 &&
    d >= 100 &&
    d <= 1500 &&
    h >= 100 &&
    h <= 600
  );
}

type Point = [number, number];
type Wall = { start: Point; end: Point; height: number };
function vector(v: unknown, length: number): v is number[] {
  return Array.isArray(v) && v.length === length && v.every(Number.isFinite);
}

// Read only wall geometry. Apple encodes simd matrices in column-major order.
// The companion app can omit everything else (including detected objects).
function wall(value: unknown, minimal: boolean): Wall | undefined {
  if (!value || typeof value !== "object") return;
  const { start, end, height, dimensions, transform } = value as Record<
    string,
    unknown
  >;
  if (minimal) {
    if (vector(start, 2) && vector(end, 2) && typeof height === "number")
      return { start: start as Point, end: end as Point, height };
    return;
  }
  if (!vector(dimensions, 3) || !Array.isArray(transform)) return;
  const m: unknown[] = transform.flat();
  if (
    !vector(m, 16) ||
    dimensions[0] <= 0 ||
    Math.abs(Math.hypot(m[0], m[2]) - 1) > 0.05
  )
    return;
  const x = (m[0] * dimensions[0]) / 2,
    z = (m[2] * dimensions[0]) / 2;
  return {
    start: [m[12] - x, m[14] - z],
    end: [m[12] + x, m[14] + z],
    height: dimensions[1],
  };
}

export function readRoom(input: unknown): Size | undefined {
  if (!input || typeof input !== "object") return;
  const { walls, schema } = input as Record<string, unknown>;
  if (
    (schema && schema !== "furniradar-room-v1") ||
    !Array.isArray(walls) ||
    walls.length < 3 ||
    walls.length > 256
  )
    return;
  const points: Point[] = [],
    heights: number[] = [];
  let ux = 0,
    uz = 0,
    longest = 0;
  for (const raw of walls) {
    const w = wall(raw, !!schema);
    if (!w || !Number.isFinite(w.height) || w.height <= 0 || w.height > 6)
      return;
    const dx = w.end[0] - w.start[0],
      dz = w.end[1] - w.start[1];
    const length = Math.hypot(dx, dz);
    if (length <= 0 || !Number.isFinite(length)) return;
    if (length > longest) {
      longest = length;
      ux = dx / length;
      uz = dz / length;
    }
    points.push(w.start, w.end);
    heights.push(w.height);
  }
  // Project onto the longest wall to avoid enlarging a rotated rectangle.
  // This is an editable envelope, not a polygonal clearance guarantee.
  const extent = (xs: number[]) =>
    Math.round((Math.max(...xs) - Math.min(...xs)) * 100);
  const result = {
    w: extent(points.map(([x, z]) => x * ux + z * uz)),
    d: extent(points.map(([x, z]) => z * ux - x * uz)),
    h: Math.round(
      100 * heights.sort((a, b) => a - b)[Math.floor(heights.length / 2)]
    ),
  };
  if (validRoom(result)) return result;
}

export type Placement = {
  piece: StudioPiece;
  x: number;
  z: number; // footprint centre in cm, measured from the back left
  w: number;
  d: number;
  turn: number; // quarter turns around the vertical axis
};
export function fitsAt(room: Size, p: Placement, others: Placement[]) {
  const { x, z, w, d } = p;
  return (
    [x, z, w, d].every(Number.isFinite) &&
    w > 0 &&
    d > 0 &&
    p.piece.product.size!.h <= room.h &&
    x >= w / 2 &&
    z >= d / 2 &&
    x + w / 2 <= room.w &&
    z + d / 2 <= room.d &&
    others.every(
      (q) =>
        q.piece === p.piece ||
        Math.abs(q.x - x) >= (w + q.w) / 2 ||
        Math.abs(q.z - z) >= (d + q.d) / 2
    )
  );
}

const sideGap = 12;
const coffeeGap = 25;
const needsSeat = (a: StudioPiece) => a.role === "desk" || a.role === "table";

// Necessary bounds only. A third piece may change the main item's offset,
// so a failed two-piece arrangement alone cannot rule out a triple.
export function roomConstraints(room: Size) {
  const valid = validRoom(room);
  const canUse = ({ product: { size } }: StudioPiece) =>
    valid &&
    !!size &&
    size.h <= room.h &&
    ((size.w <= room.w && size.d <= room.d) ||
      (size.d <= room.w && size.w <= room.d));

  function along(a: StudioPiece, b: StudioPiece, w: number, d: number) {
    const A = a.product.size!,
      B = b.product.size!;
    if (A.w > w || A.d > d) return false;
    // Tiny slack keeps a fractional-centimetre edge for the exact check.
    if (needsSeat(a) || b.role === "coffee") {
      const offset = needsSeat(a) ? 0 : coffeeGap;
      return B.w <= w && A.d + B.d + offset <= d + 1e-7;
    }
    if (a.role === "bed") return B.d <= d && A.w + B.w + sideGap <= w + 1e-7;
    // Two non-overlapping rectangles must be separated on at least one
    // axis. The secondary object may be turned against an adjacent wall.
    const separate = (x: number, z: number) =>
      x <= w && z <= d && (A.w + x <= w + 1e-7 || A.d + z <= d + 1e-7);
    return separate(B.w, B.d) || separate(B.d, B.w);
  }
  return Object.assign((plan: StudioPlan) => !!arrange(room, plan), {
    canUse,
    canPair: (a: StudioPiece, b: StudioPiece) =>
      along(a, b, room.w, room.d) || along(a, b, room.d, room.w),
  });
}

// Try a styled composition first. In small spaces, place auxiliary pieces
// alongside or across from the main piece, then try the adjacent wall.
export function arrange(room: Size, plan: StudioPlan): Placement[] | undefined {
  if (
    !validRoom(room) ||
    plan.items.length < 2 ||
    plan.items.length > 3 ||
    plan.items.some((p) => !p.product.size)
  )
    return;
  const [a, b, c] = plan.items;
  const seat = needsSeat(a);
  const front = seat || b.role === "coffee";
  const bedside = a.role === "bed";
  const A = a.product.size!,
    B = b.product.size!,
    C = c?.product.size;
  if (plan.items.some((p) => p.product.size!.h > room.h)) return;
  for (const rotate of [false, true]) {
    const W = rotate ? room.d : room.w,
      D = rotate ? room.w : room.d;
    const pos = (
      piece: StudioPiece,
      x: number,
      z: number,
      turn = 0
    ): Placement => {
      const size = piece.product.size!;
      if (rotate) turn = (turn + 1) % 4;
      return {
        piece,
        x: rotate ? z : x,
        z: rotate ? room.d - x : z,
        w: turn % 2 ? size.d : size.w,
        d: turn % 2 ? size.w : size.d,
        turn,
      };
    };
    const gap = sideGap;
    const row =
      A.w + (front ? 0 : B.w + gap) + (C && c.role !== "tv" ? C.w + gap : 0);
    const start = (W - row) / 2;
    const remaining = Math.max(0, D - A.d - (front ? B.d : 0));
    const inset =
      a.role === "table"
        ? Math.min(50, remaining / 2)
        : Math.min(bedside ? 5 : 14, remaining);
    for (const left of [
      start + (C && c.role !== "tv" ? C.w + gap : 0),
      (W - A.w) / 2,
      0,
      W - A.w,
    ]) {
      const main = pos(a, left + A.w / 2, inset + A.d / 2);
      if (!fitsAt(room, main, [])) continue;
      const edge = (piece: StudioPiece, size: Size) => [
        pos(
          piece,
          left - size.w / 2 - gap,
          Math.min(12, D - size.d) + size.d / 2
        ),
        pos(piece, left + A.w + size.w / 2 + gap, size.d / 2 + 5),
        pos(piece, size.w / 2, size.d / 2),
        pos(piece, W - size.w / 2, size.d / 2),
        pos(piece, size.d / 2, D - size.w / 2, 1),
        pos(piece, W - size.d / 2, D - size.w / 2, 3),
        pos(piece, W - size.w / 2, D - size.d / 2, 2),
        pos(piece, size.w / 2, D - size.d / 2, 2),
      ];
      // The bedside table must stay at the head of the bed. A coffee table
      // belongs in front of the seat with space to reach it from the sofa.
      const seconds = front
        ? (seat ? [16, 0] : [38, coffeeGap]).map((offset) =>
            pos(b, left + A.w / 2, inset + A.d + B.d / 2 + offset, seat ? 2 : 0)
          )
        : bedside
        ? [left + A.w + gap + B.w / 2, left - gap - B.w / 2].map((x) =>
            pos(b, x, inset + B.d / 2)
          )
        : [
            pos(
              b,
              left + A.w + gap + B.w / 2,
              inset + Math.max(A.d / 2, B.d / 2)
            ),
            ...edge(b, B),
          ];
      for (const second of seconds) {
        if (!fitsAt(room, second, [main])) continue;
        const pair = [main, second];
        if (!C) return pair;
        const positions =
          c.role === "tv"
            ? [
                pos(
                  c,
                  Math.max(C.w / 2, Math.min(W - C.w / 2, left + A.w / 2)),
                  D - C.d / 2 - 5,
                  2
                ),
              ]
            : edge(c, C);
        const third = positions.find((p) => fitsAt(room, p, pair));
        if (third) return [...pair, third];
      }
    }
  }
}
