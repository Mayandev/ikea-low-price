// Match the product type only. Colours and sizes follow the first comma.
const types = new Map();
for (const [category, labels] of Object.entries(
  require("../data/categories.json")
)) {
  for (const [label, names] of Object.entries(labels)) {
    for (const name of names) types.set(name, { category, label });
  }
}
module.exports = (description) =>
  types.get(description.split(",")[0].trim()) || {
    category: "其他",
    label: description.split(",")[0],
  };
