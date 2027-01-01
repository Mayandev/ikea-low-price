const types = require("../data/furniture-types.json");
const markets = ["cn", ...Object.keys(require("../data/markets.json"))];

// Keep a market landing page even during a feed outage. Only publish a room
// collection when there is a useful selection of local, non-promotional items.
function furniturePages(products) {
  const routes = [];
  for (const market of markets) {
    const path = "/furniture/" + market;
    routes.push({ path, market, room: "all" });
    const counts = new Map();
    for (const p of products) {
      const family = p.offers.find((o) => o.key === market)?.family;
      if (!family) continue;
      const room = types[family][2];
      counts.set(room, (counts.get(room) || 0) + 1);
    }
    for (const [room, count] of counts)
      if (count >= 3) routes.push({ path: path + "/" + room, market, room });
  }
  return routes;
}

// Resolve only assembled measurements of the exact same article. Prefer
// published metric figures to rounded inches. Omit inconsistent footprints.
function outerSize(rows) {
  const sizes = Object.entries(rows).filter(([, row]) => row.outer);
  if (!sizes.length) return;
  const metric = sizes.filter(([key]) => key !== "us");
  const reference = (metric[0] || sizes[0])[1].outer;
  for (const [key, row] of sizes) {
    const tolerance = key === "us" ? 0.7 : 0.1;
    if (
      row.outer.some(
        (cm, axis) =>
          Math.abs(Math.round(cm * 10) - Math.round(reference[axis] * 10)) >
          tolerance * 10
      )
    )
      return;
  }
  return reference;
}
module.exports = { furniturePages, outerSize };
