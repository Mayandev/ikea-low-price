import { classify } from "../scripts/arCatalog";
import catalogModels from "../data/ar-models.json";
import { productHref, Size } from "./fit";
import type { Market, Product } from "./world";

export type Measured = Product & { size: Size };

// Regional SKUs can share the same model only for identical variants.
// Keep leading zeros. Model dimensions are checked against the catalog in CI.
const models: Record<string, string> = catalogModels;

// A verified size alone enables fit checks, not a 3D preview.
export function canPreview(p: Product): p is Measured {
  return !!p.size && !!models[p.id];
}

export function furnitureType({
  label,
  name,
}: Pick<Product, "label"> & Partial<Pick<Product, "name">>) {
  return classify({ label, name });
}

// Retain colour and finish, omitting the nominal size. The measured outer
// dimensions are displayed separately and can differ from the product name.
export function arVariant(p: Product, market: Market, locale: string) {
  if (market === "cn" && locale === "zh-CN" && canPreview(p)) {
    return p.cnDescription?.split(/，\s*\d+(?:[.,]\d+)?[x×\s]/)[0];
  }
}

// Model IDs group regional variants with the same installation requirements.
const wallUnits = new Set([
  "10326791",
  "10502355",
  "40496310",
  "40604022",
  "50326789",
  "50372267",
  "80604020",
  "90326792",
  "90372265",
  "90500277",
  "10470830",
  "10569096",
  "00610770", // GREJIG wall pockets
  "00633494",
  "10136512", // VARIERA bag dispenser
]);

export function placementNote(p: Product) {
  const model = models[p.id];
  if (!model) return;
  const series = p.name?.split(" ")[0];
  if (model === "00603114") return "arWallUnit";
  if (
    p.offers?.some((o) => o.family === "coffee" || o.family === "side") &&
    ["VITTERYD", "ÖSTAVALL", "BOLLSIDAN"].includes(series)
  )
    return "arLiftTable";
  if (p.offers?.some((o) => o.family === "bed")) {
    if (
      p.offers.some((o) =>
        /day[- ]?bed|tagesbett|坐卧两用床/i.test(o.description || "")
      )
    )
      return "arDayBed";
    return "arBedFrame";
  }
  if (["RULLERUM", "LJUNGBYHED", "SAXVALLEN", "ESKILSTUNA"].includes(series))
    return "arRecliner";
  if (p.offers?.some((o) => o.family === "wardrobe")) {
    if (["AURDAL", "ELVARLI", "JONAXEL"].includes(series))
      return "arOpenWardrobe";
    if (series === "BOAXEL") return "arWallUnit";
    return "arAnchor";
  }
  if (
    p.offers?.some((o) => o.family === "desklight" || o.family === "tablelight")
  )
    return "arTableLight";
  if (p.offers?.some((o) => o.family === "floorlight")) return "arFloorLamp";
  if (p.label === "沙发床" && p.offers?.some((o) => o.family === "sofa"))
    return "arFoldedSofa";
  if (
    p.offers?.some((o) => o.family === "desk") &&
    [
      "MITTZON",
      "UTESPELARE",
      "TROTTEN",
      "BOLLSIDAN",
      "IDÅSEN",
      "TRAVSPORT",
    ].some((n) => p.name?.startsWith(n)) &&
    (p.size?.h || 0) > 75
  )
    return "arAdjustableDesk";
  if (
    p.offers?.some((o) => o.family === "table") &&
    [
      "10592737",
      "30592736",
      "70529465",
      "20586000",
      "20600789",
      "30600784",
    ].includes(model)
  )
    return "arUnfolded";
  if (p.name === "MARIUS" || p.name === "MAMMUT") return "arStoolLegs";
  if (model === "10605424" || model === "30605423") return "arSandsberg";
  if (model === "10255307") return "arFejan";
  if (model === "10257429") return "arMirror";
  if (p.name === "MULIG" || p.name === "BRUKSVARA") return "arClothesRack";
  if (p.name === "ANTILOP") return "arHighchair";
  if (model === "60480544") return "arBasketHandle";
  if (model === "80217798" || model === "00217797") return "arFoldingChair";
  if (model === "30303736" || model === "70443928") return "arRail";
  if (p.name === "PÅLYCKE") return "arClip";
  if (wallUnits.has(model)) return "arWallUnit";
  if (p.name === "TRONES") return "arTrones";
  if (p.name === "HAMMARN") return "arHammarn";
  if (p.name === "FRIDHULT") return "arFridhult";
  if (p.name === "GLOSTAD" && p.label === "沙发") return "arBackrest";
  if (p.name === "TÄRNÖ" || p.name === "PLUTTEN") return "arUnfolded";
  if (p.name === "TUFFING") return "arLadder";
  if (p.label === "办公椅" || p.name === "LOBERGET / SIBBEN")
    return "arOfficeChair";
  if (p.label === "鞋架") return;
  if (furnitureType(p) === "storage" || p.name === "SUNNERSTA")
    return "arAnchor";
}

export function asset({ id }: Pick<Product, "id">) {
  if (!models[id]) throw new Error("Unavailable AR model: " + id);
  return "/ar/models/" + models[id];
}

export const gaps = [0, 5, 10, 20];
export const defaultGap = 5;

// Catalog dimensions in cm. Models use metres, +Y up and +Z facing forward.
// Align backs to the same wall and use the first item's centre as the origin.
export function layout(items: Measured[], gap: number) {
  const first = items[0].size;
  let width = 0;
  const parts = items.map((p, i) => {
    if (i) width += gap;
    const left = width;
    const x = width + (p.size.w - first.w) / 2;
    const z = (p.size.d - first.d) / 2;
    width += p.size.w;
    const metres = (cm: number) => Math.round(cm * 100) / 10000 + "m";
    return {
      left,
      size: p.size,
      name: p.name,
      path: asset(p),
      sofa: furnitureType(p) === "sofas",
      offset: metres(x) + " 0m " + metres(z),
    };
  });
  return {
    parts,
    size: {
      w: Math.round(width * 10) / 10,
      d: Math.max(...items.map((p) => p.size.d)),
      h: Math.max(...items.map((p) => p.size.h)),
    },
  };
}

// Only public SKU numbers and the chosen gap travel in a shared fragment.
// Never include room dimensions, budgets or the rest of the saved list.
export function arPath(items: Measured[], market: Market, gap: number) {
  const path = productHref(items[0].id, market) + "#ar";
  return items.length === 1
    ? path
    : path +
        "=" +
        items
          .slice(1)
          .map((p) => p.id)
          .join(",") +
        ":" +
        gap;
}

export function parseScene(hash: string) {
  if (hash === "#ar") return { ids: [], gap: defaultGap };
  const match = /^#ar=(s?\d{8}(?:,s?\d{8})?):(\d{1,2})$/.exec(hash);
  if (match && gaps.includes(Number(match[2])))
    return { ids: match[1].split(","), gap: Number(match[2]) };
}

export function resolveScene(
  ids: string[],
  products: Product[],
  market: Market
) {
  return ids.map((id) => {
    const p = products.find((item) => item.id === id);
    if (!p || !canPreview(p) || !p.offers.some((o) => o.key === market))
      throw new Error("Unavailable AR item");
    return p;
  });
}
