import type { Point } from "./measure";

export type FloorReading = {
  error?: "level" | "size" | "angle";
  w?: number;
  d?: number;
  fourth?: Point;
};

const cm = (metres: number) => Math.floor(metres * 100 + 1e-6);
const validSize = (metres: number) => metres >= 1 - 1e-8 && metres <= 15 + 1e-8;

// A, B and C are consecutive floor corners in one XR local space (metres).
// Use AB for width and the perpendicular component of BC for depth, so a
// slightly diagonal reading cannot overstate the available depth. Round
// both estimates down to whole centimetres.
export function scanFloor(points: Point[]): FloorReading {
  const [a, b, c] = points;
  if (points.some((p) => ![p.x, p.y, p.z].every(Number.isFinite)))
    return { error: "level" };
  if (!b) return {};
  const heights = points.map((p) => p.y);
  if (Math.max(...heights) - Math.min(...heights) > 0.04 + 1e-8)
    return { error: "level" };

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const width = Math.hypot(dx, dz);
  if (!validSize(width)) return { error: "size" };
  const w = cm(width);
  if (!c) return { w };

  const bx = c.x - b.x;
  const bz = c.z - b.z;
  const length = Math.hypot(bx, bz);
  if (length < 1 - 1e-8) return { w, error: "size" };
  const along = (bx * dx + bz * dz) / width;
  if (Math.abs(along) > length * Math.sin((7 * Math.PI) / 180))
    return { w, error: "angle" };
  const depth = (bz * dx - bx * dz) / width;
  if (!validSize(Math.abs(depth))) return { w, error: "size" };
  return {
    w,
    d: cm(Math.abs(depth)),
    fourth: {
      x: a.x - (dz * depth) / width,
      y: a.y,
      z: a.z + (dx * depth) / width,
    },
  };
}
