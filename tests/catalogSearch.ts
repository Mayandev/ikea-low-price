import { strict as assert } from "assert";
import { productMatcher } from "../src/catalogSearch";
import type { Product } from "../src/world";

const box: Product = {
  id: "10180939",
  name: "SAMLA",
  cnName: "SAMLA 萨姆拉",
  cnDescription: "盒子，透明，39x28x14 厘米/11 公升",
  label: "收纳盒",
  category: "收纳",
  type: "",
  deType: "",
  image: "",
  offers: [],
};
for (const query of [
  "",
  "  ",
  "101.809.39",
  "１０１－８０９－３９",
  "101 809 39 萨姆拉",
  "透明 samla",
  "SAMLA 收纳箱 透明",
  "storage box",
  "収納ボックス",
  "Aufbewahrung",
  "11L",
  "11 升 透明",
  "11000 ml",
  "39 × 28 × 14 cm",
  "39*28*14 厘米",
  "140mm",
  "11 L 14厘米 透明",
])
  assert(productMatcher(query)(box), query);
for (const query of [
  "101.809.38",
  "000.000.00",
  "透明 白色",
  "1 L",
  "11ml",
  "4cm",
  "39×28×15cm",
  "11 L 13cm",
  "保鲜盒",
  "非收录商品",
])
  assert(!productMatcher(query)(box), query);
assert(
  !productMatcher("储物箱")({ ...box, cnDescription: "储物袋，55x49x19 厘米" })
);
const foodBox = {
  ...box,
  id: "60597105",
  name: "PRUTA",
  cnName: "PRUTA 普塔",
  category: "餐厨",
  label: "厨房收纳",
  cnDescription: "附盖食品盒，蓝色，0.6 公升",
};
assert(productMatcher("600ml 保鲜盒")(foodBox));
assert(productMatcher("0,6 L PRUTA")(foodBox));
assert(productMatcher("60cl food container")(foodBox));
assert(!productMatcher("6L")(foodBox));
const lamp = {
  ...box,
  id: "s39420401",
  name: "ÖSTER",
  label: "工作灯",
  category: "灯具",
  deType: "Tischleuchte",
  cnName: undefined,
  cnDescription: undefined,
};
for (const query of [
  "oster 灯具",
  "台灯",
  "lamp desk",
  "Tischleuchte",
  "394.204.01",
  "S394-204-01",
])
  assert(productMatcher(query)(lamp), query);

// A product object can survive a market switch. Never match a size or colour
// from a different market, including when a local description is absent.
const local: Product = {
  ...box,
  offers: [
    { key: "cn", price: 7, cny: 7, unit: "" },
    {
      key: "gb",
      price: 1,
      cny: 9,
      unit: "",
      description: "Storage box, pink, 5 l",
    },
    {
      key: "us",
      price: 1,
      cny: 7,
      unit: "",
      description: "Storage box, blue, 20 oz",
    },
    { key: "au", price: 1, cny: 4, unit: "" },
  ],
};
assert(productMatcher("11 L", "cn")(local));
assert(!productMatcher("11 L", "gb")(local));
assert(productMatcher("5 L pink SAMLA", "gb")(local));
assert(!productMatcher("pink", "cn")(local));
assert(productMatcher("20oz", "us")(local));
assert(!productMatcher("20oz", "gb")(local));
assert(!productMatcher("11L", "au")(local));
assert(productMatcher("SAMLA storage", "au")(local));
assert(productMatcher("11 L 透明")(local));
