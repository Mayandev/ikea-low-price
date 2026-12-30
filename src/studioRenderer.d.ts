import type { Size } from "./fit";
import type { Placement } from "./studioRoom";
export function createStudio(
  canvas: HTMLCanvasElement,
  room: Size,
  sample: boolean,
  onFailure: () => void
): {
  update(placements: Placement[], ready: () => void): void;
  reset(): void;
  dispose(): void;
};
