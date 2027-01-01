import { labels } from "./labels";
import { Market, normalize, Product } from "./world";

// Expand the indexed type, never the whole department for a specific item.
const aliases: Record<string, string> = {
  餐厨: "厨房 kitchenware",
  收纳篮: "储物篮 收纳筐 储物筐",
  收纳推车: "小推车 置物推车 trolley",
  置物架: "搁架 shelf shelves",
  书柜: "书架 bookshelf bookshelves",
  床头柜: "床头桌 nightstand bedside table",
  床头桌: "床头柜 nightstand bedside table",
  沙发: "couch",
  沙发床: "sofabed sofa bed sleeper sofa",
  休闲椅: "单人沙发 扶手椅 lounge chair",
  办公椅: "电脑椅 转椅 desk chair",
  书桌: "办公桌 写字台 电脑桌 computer desk",
  衣柜: "衣橱 closet",
  抽屉柜: "斗柜 dresser",
  床与床架: "床架 bed frame",
  电视柜: "电视机柜 tv stand tv unit",
  工作灯: "台灯 书桌灯 desk lamp",
  台灯: "桌灯 床头灯 bedside lamp table lamp",
  花卉绿植: "绿植 盆栽 植物 plant potted plant 観葉植物 Grünpflanzen",
  相框与装饰: "挂画 装饰画 海报 poster wall art ポスター Wandbild",
  地毯与地垫: "地毯 地垫 carpet area rug ラグ Teppich",
  窗帘: "纱帘 遮光帘 curtains drapes カーテン Vorhänge",
  垃圾桶: "垃圾筒 trash can rubbish bin",
  餐盘: "盘子 碟子",
};

function fold(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d)\s*[×*x]\s*(?=\d)/g, "$1x");
}

// Compare explicit sizes only. A 45 L box is not a 5 L box, and exterior
// dimensions do not imply usable volume. Use millimetres and millilitres.
const factors: Record<string, number> = {
  cm: 10,
  厘米: 10,
  mm: 1,
  毫米: 1,
  l: 1000,
  升: 1000,
  公升: 1000,
  cl: 10,
  厘升: 10,
  ml: 1,
  毫升: 1,
  oz: 1,
};
function sizes(text: string) {
  const keys: string[] = [];
  const rest = text.replace(
    /((?:\d{1,5}(?:[.,]\d{1,3})?x){0,2}\d{1,5}(?:[.,]\d{1,3})?)\s*(厘米|毫米|公升|厘升|毫升|升|cm|mm|ml|cl|oz|l)(?![a-z])/g,
    (_, value: string, unit: string) => {
      const length = /cm|mm|米/.test(unit);
      const parts = value
        .split("x")
        .map((v) =>
          Number((Number(v.replace(",", ".")) * factors[unit]).toFixed(3))
        );
      if (length) {
        keys.push(parts.join("x") + "mm");
        if (parts.length > 1) keys.push(...parts.map((n) => n + "mm"));
      } else keys.push(parts.join("x") + (unit === "oz" ? "oz" : "ml"));
      return " ";
    }
  );
  return { keys, rest };
}

// Listings reuse product objects across searches and local market changes.
const cache = new WeakMap<
  Product,
  { market: Market; text: string; keys: string[] }
>();
function index(p: Product, market: Market) {
  const cached = cache.get(p);
  if (cached?.market === market) return cached;
  const description =
    market === "cn"
      ? p.cnDescription
      : p.offers.find((o) => o.key === market)?.description;
  const details = fold([description, p.type, p.deType].join(" "));
  const family = p.offers.find((o) => o.key === market)?.family;
  const fields = [
    family === "chair"
      ? "餐椅 dining chair ダイニングチェア Esszimmerstuhl"
      : family === "table"
      ? "餐桌 dining table ダイニングテーブル Esstisch"
      : "",
    p.id,
    p.name,
    p.cnName,
    details,
    p.label,
    p.category,
    ...(labels[p.label] || []),
    ...(labels[p.category] || []),
    aliases[p.label],
    aliases[p.category],
    p.label === "收纳盒" && !/储物袋|storage case/.test(details)
      ? "收纳箱 储物盒 储物箱 整理箱 storage box"
      : "",
    /食品盒|food container/.test(details) ? "保鲜盒 食品盒 food container" : "",
  ];
  const item = {
    market,
    text: normalize(fold(fields.join(" "))),
    keys: sizes(fold(description || "")).keys,
  };
  cache.set(p, item);
  return item;
}

// Compile once per query, then reuse the predicate for the current market.
export function productMatcher(
  query: string,
  market: Market = "cn"
): (product: Product) => boolean {
  const q = fold(query);
  const id = normalize(q);
  if (!id) return () => true;
  if (/^s?\d{8}$/.test(id)) return (p) => p.id === id || p.id === "s" + id;

  const { keys, rest } = sizes(q);
  const terms = rest
    .replace(/(\d{3})[. -](\d{3})[. -](\d{2})/g, "$1$2$3")
    .split(/[\s,、]+/)
    .map(normalize)
    .filter(Boolean);
  if (!terms.length && !keys.length) return () => false;
  return (p) => {
    const item = index(p, market);
    return (
      keys.every((key) => item.keys.includes(key)) &&
      terms.every((term) => item.text.includes(term))
    );
  };
}
