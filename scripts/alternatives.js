// Compare the original local item type, not a translated department. The
// catalogue's broad labels group incompatible products such as towels/cloths.
const types = new Set([
  "搁架单元",
  "抽屉柜",
  "储物袋",
  "收纳盒",
  "平织地毯",
  "画框",
  "垃圾桶",
  "碗",
  "餐具滤干架",
  "手机支架",
  "搁板插件",
  "储物盒",
  "附盖储物盒",
  "附盖食品盒",
  "深盘",
  "洗碗刷",
  "附盖罐",
  "大杯",
  "杯子",
  "上菜用碗",
  "餐盘",
  "门垫",
  "附塞瓶子",
  "砧板",
  "脸盆",
  "浴巾",
  "带格储物盒",
  "方便储物篮",
  "冰箱储物盒",
  "挂钟",
  "衣架",
  "Storage basket",
  "Shelving unit",
  "Shelf unit",
  "Bookcase",
  "Table",
  "Waste bin",
  "Trash can",
  "Vase",
  "Rug",
  "Storage case",
  "Clothes rack",
  "Food container with lid",
  "Stool",
  "Organiser",
  "Organizer",
  "Side table",
  "Bowl",
  "Storage box",
  "Mirror",
  "Plate",
  "Mug",
  "Bedside table",
  "Nightstand",
  "Frame",
  "Plant pot",
  "Clip-on basket",
  "Chair",
  "Soft toy",
  "Drawer unit",
  "Desk",
  "Chair pad",
  "Moving box",
  "2-seat sofa",
  "Potted plant",
  "Swivel chair",
  "Clip-on multi-purpose rack",
  "Scissors",
  "Bücherregal",
  "Regal",
  "Schüssel",
  "Duftkerze im Glas",
  "Teppich flach gewebt",
  "Abfalleimer",
  "Tiefer Teller",
  "Schuhaufbewahrung",
  "Teller",
  "Sortierbox",
  "Vorratsbehälter mit Deckel",
  "Korb",
  "Becher",
  "Dessertteller",
  "Kommode mit 2 Schubladen",
  "Drehstuhl",
  "Hocker",
  "Spiegel",
  "Hängekorb",
  "Ablagetisch",
  "Stuhl",
  "Rahmen",
  "Sessel",
  "Umzugskarton",
]);

function groupKey(description, offer, name) {
  const type = description.split(/[,，]/)[0].trim();
  if (!types.has(type) || offer.member || offer.expires) return;
  // "Frame" can be a photo frame or a furniture chassis. Keep ambiguous
  // names and known kits out until their function/pack count is verified.
  if ((type === "Frame" || type === "Rahmen") && name !== "YLLEVAD") return;
  if (["GLOSTAD", "GLIS", "KINNASJÖ", "MÅLA"].includes(name)) return;
  // Exclude bundles where the number of pieces is not part of the quote.
  if (
    /\d+\s*(?:件|个|只|套|pack|pieces?|Stück)/i.test(description) &&
    !offer.unit
  )
    return;
  if (offer.unit && !/^(件|\d+ [个件枚片只条](?:装|套)?)$/.test(offer.unit))
    return;
  const outdoors =
    /(?:, |，)(?:outdoor|draußen|für draußen|户外)(?:,|，|$)/i.test(
      description
    );
  return [offer.key, type, offer.unit, outdoors].join("|");
}

function buildMatches(products, describe) {
  const groups = new Map();
  for (const product of products) {
    for (const offer of product.offers) {
      const description = describe(product, offer.key);
      const key = groupKey(description, offer, product.name);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ product, price: offer.price, description });
    }
  }
  const matches = new Map();
  for (const [key, items] of groups) {
    const market = key.split("|")[0];
    items.sort(
      (a, b) => a.price - b.price || a.product.id.localeCompare(b.product.id)
    );
    for (const item of items) {
      const cheaper = [];
      for (const other of items) {
        if (other.price >= item.price || cheaper.length === 3) break;
        if (
          cheaper.some(
            (row) =>
              row.product.name === other.product.name &&
              row.price === other.price
          )
        )
          continue;
        cheaper.push(other);
      }
      if (cheaper.length) matches.set(market + "/" + item.product.id, cheaper);
    }
  }
  return matches;
}
module.exports = { groupKey, buildMatches };
