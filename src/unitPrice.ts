import type { Offer } from "./world";

type Basis = "L" | "m²" | "ft²" | "oz";
type Rate = { unit: Basis; price: number };

// Use explicitly labelled volume, never a box's exterior dimensions.
// For floor coverings and towels use rectangular measurements only.
export function unitPrice(
  description: string,
  offer: Pick<Offer, "unit" | "price">
): Rate | undefined {
  const pack = offer.unit.match(/^(\d+) (?:件套|件装|个装|只装|个|只)$/);
  const qty = pack
    ? Number(pack[1])
    : !offer.unit || offer.unit === "件"
    ? 1
    : 0;
  if (!qty) return;
  const type = description.split(/[,，]/)[0];
  const spec = description.replace(/(\d),(\d)/g, "$1.$2").trim();
  const rate = (unit: Basis, n: number) =>
    n > 0 ? { unit, price: offer.price / (qty * n) } : undefined;
  if (
    [
      "Rug",
      "Teppich flach gewebt",
      "平织地毯",
      "浴巾",
      "门垫",
      "Bath towel",
    ].includes(type)
  ) {
    const metric = spec.match(
      /[,，]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:cm|厘米)$/i
    );
    if (metric)
      return rate("m²", (Number(metric[1]) * Number(metric[2])) / 10000);
    const feet = spec.match(
      /,\s*(\d+)\s*'\s*(\d+)\s*"\s*x\s*(\d+)\s*'\s*(\d+)\s*"$/
    );
    if (feet)
      return rate(
        "ft²",
        (Number(feet[1]) + Number(feet[2]) / 12) *
          (Number(feet[3]) + Number(feet[4]) / 12)
      );
    return;
  }
  // A slash after dimensions can introduce total capacity. A slash
  // between capacities (e.g. 1/0.4 L) denotes different sizes in a kit.
  const capacity = spec.match(
    /(?:[,，]|(?:cm|厘米|mm|毫米|")\s*\/)\s*(\d+(?:\.\d+)?)\s*(ml|cl|l|毫升|厘升|公升|升|oz)$/i
  );
  if (!capacity) return;
  const n = Number(capacity[1]);
  const symbol = capacity[2].toLowerCase();
  if (symbol === "oz") return rate("oz", n);
  return rate(
    "L",
    n /
      (symbol === "ml" || symbol === "毫升"
        ? 1000
        : symbol === "cl" || symbol === "厘升"
        ? 100
        : 1)
  );
}

export function compareUnitPrices(a: Rate | undefined, b: Rate | undefined) {
  if (!a || !b || a.unit !== b.unit) return;
  return { left: a, right: b };
}
