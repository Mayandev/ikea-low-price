import ideas from "../data/ideas.json";
import type { Market } from "./world";
export type Scene = keyof typeof ideas;
export const scenes = Object.keys(ideas) as Scene[];
export function ideaPath(market: Market, scene: Scene = "rental") {
  return "/ideas/" + market + "/" + scene;
}
