import { strict as assert } from "assert";
import { nearBudget } from "../src/nearBudget";
import type { Market, Product } from "../src/world";

function item(id: string, price: number, key: Market = "cn"): Product {
  return {
    id,
    name: id,
    image: "",
    label: "",
    category: "",
    type: "",
    deType: "",
    offers: [{ key, price, cny: price, unit: "" }],
  };
}

const local = item("box", 10.01);
local.offers.unshift(item("box", 0.9, "gb").offers[0]);
const member = item("member", 10.01);
member.offers[0].member = true;
const products = [item("usd", 10.001, "us"), item("larger", 12), member, local];
const result = nearBudget(products, "cn", 10);
assert.equal(result?.product, local);
assert.equal(result?.offer.key, "cn");
assert.equal(result?.gap, 0.01);
assert.equal(nearBudget(products, "cn", 10.01), undefined);
assert.equal(nearBudget(products, "cn", 0), undefined);
assert.equal(nearBudget(products, "au", 1), undefined);
assert.equal(nearBudget([], "gb", 1), undefined);
assert.equal(nearBudget([member], "cn", 9.99)?.offer.member, true);
assert.equal(nearBudget([item("yen", 501, "jp")], "jp", 500)?.gap, 1);
assert.equal(nearBudget([item("yen", 501.4, "jp")], "jp", 500), undefined);
assert.equal(nearBudget([item("invalid", NaN)], "cn", 5), undefined);
assert.equal(nearBudget([item("invalid", 10.001)], "cn", 5), undefined);
