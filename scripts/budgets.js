// Only these curated combinations get indexable URLs. All other filters
// stay as query parameters on the closest market or budget collection.
const levels = require("../data/budgets.json");
const budgets = Object.entries(levels).flatMap(([market, amounts]) => {
  const entries = amounts.map((max) => ({ max, department: "all" }));
  entries.push(
    { max: amounts[2], department: "storage" },
    { max: amounts[3], department: "furniture" }
  );
  return entries.map(({ max, department }) => {
    const slug =
      (department === "all" ? "" : department + "-") + "up-to-" + max;
    return {
      market,
      max,
      department,
      slug,
      path: "/budget/" + market + "/" + slug,
    };
  });
});
module.exports = { budgets };
