// Shared by static routing, the sitemap, the AR filters and the HTML audit.
const batch = 12;

function classify({ label, name = "" }) {
  if (["落地灯", "工作灯", "台灯"].includes(label)) return "lighting";
  if (label === "收纳脚凳") return "seating";
  if (label === "衣架" || label === "镜子" || label === "时钟")
    return "organizers";
  if (
    name === "JONAXEL" ||
    name === "BESTÅ" ||
    name === "SUNNERSTA" ||
    label === "鞋架"
  )
    return "storage";
  if (/收纳/.test(label)) return "organizers";
  if (label === "沙发" || label === "沙发床") return "sofas";
  if (/桌|茶几/.test(label)) return "tables";
  if (/柜|置物架/.test(label)) return "storage";
  if (label === "床与床架" || label === "床垫") return "beds";
  if (/[椅凳]子?$/.test(label)) return "seating";
}

function catalogPath(market, type = "all", page = 1) {
  return (
    "/ikea-ar/" +
    market +
    (type === "all" ? "" : "/" + type) +
    (page === 1 ? "" : "/page/" + page)
  );
}

function catalogPages(products, models) {
  const groups = new Map();
  for (const p of products) {
    if (!p.size || !models[p.id]) continue;
    const category = classify(p);
    for (const { key: market } of p.offers) {
      for (const type of category ? ["all", category] : ["all"]) {
        const key = catalogPath(market, type);
        if (!groups.has(key)) groups.set(key, { market, type, count: 0 });
        groups.get(key).count++;
      }
    }
  }
  return [...groups.values()].flatMap(({ market, type, count }) =>
    Array.from({ length: Math.ceil(count / batch) }, (_, i) => ({
      market,
      type,
      page: i + 1,
      path: catalogPath(market, type, i + 1),
    }))
  );
}

module.exports = { batch, classify, catalogPath, catalogPages };
