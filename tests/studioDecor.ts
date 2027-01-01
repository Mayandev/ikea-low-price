import { studioData } from "../src/studioData";
import { strict as assert } from "assert";
import { readFileSync } from "fs";
import { marketKeys, Product } from "../src/world";
import { studioPlans, roomSlots, availableIntents } from "../src/studioPlans";
import { arrange, sampleRoom } from "../src/studioRoom";
import { cents } from "../src/planning";
import {
  Accents,
  additions,
  availableDecor,
  decorCatalog,
  decorKinds,
  localDecor,
  readSharedRoom,
  roomTotal,
  sharePath,
} from "../src/studioDecor";

const products: Product[] = JSON.parse(
  readFileSync("public/market-index.json", "utf8")
);
const catalog = decorCatalog(products);
let sets = 0;
for (const market of marketKeys) {
  const slice = JSON.parse(
    readFileSync("public/browse/" + market + ".json", "utf8")
  );
  const { items, decor } = studioData(slice, market);
  assert.deepEqual(items, studioData(products, market).items);
  for (const p of items) {
    const offer = products
      .find((item) => item.id === p.id)!
      .offers.find((o) => o.key === market)!;
    assert.equal(p.offers[0].lowPrice, offer.lowPrice);
    assert.equal(p.offers[0].lower, offer.lower);
  }
  const local = localDecor(decor, market);
  const withoutPhotos = (rows: typeof local) =>
    rows.map(({ image, ...fields }) => fields);
  assert.deepEqual(
    withoutPhotos(local),
    withoutPhotos(localDecor(catalog, market))
  );
  assert(
    items.every((p) => p.offers.length === 1 && p.offers[0].key === market)
  );
  assert.deepEqual(
    availableIntents(items, market),
    availableIntents(products, market)
  );
  if (!products.some((p) => p.offers.some((o) => o.key === market && o.family)))
    continue;
  assert.deepEqual(
    new Set(local.map((p) => p.kind)),
    new Set(decorKinds),
    market
  );
  for (const row of local) {
    const product = products.find((p) => p.id === row.id)!;
    const offer = product.offers.find((o) => o.key === market)!;
    assert.equal(row.price, offer.price);
    assert.equal(row.lowPrice, offer.lowPrice);
    assert.equal(row.lower, offer.lower);
    assert.equal(row.kind, offer.family);
    assert(!offer.member && !offer.expires && !offer.unit);
  }
  for (const intent of availableIntents(products, market)) {
    const budget = 10000000;
    const plans = studioPlans(items, {
      market,
      intent,
      budget,
      random: () => 0.32,
      accept: (p) => !!arrange(sampleRoom, p),
    });
    assert(plans.length > 0, market + " " + intent);
    for (const plan of plans) {
      const extras: Accents = {};
      let total = cents(plan.total);
      plan.items.forEach((row, i) =>
        assert.equal(roomSlots(row.model, row.product.name)[intent], i)
      );
      for (const kind of decorKinds) {
        assert.equal(
          availableDecor(local, kind, extras, total / 100, plan, 0),
          undefined
        );
        const choice = availableDecor(local, kind, extras, budget, plan, 0)!;
        assert(choice, market + " " + kind);
        extras[kind] = choice;
        total += cents(choice.price);
        const swap = availableDecor(local, kind, extras, total / 100, plan, 0);
        if (swap) {
          assert.notEqual(swap.id, choice.id);
          assert(swap.price <= choice.price);
        }
        assert.equal(roomTotal(plan, extras), total / 100);
      }
      const link = new URL(
        sharePath(market, intent, plan, extras),
        "https://furniradar.com"
      );
      assert.equal(link.pathname, "/room-studio");
      assert.deepEqual(Array.from(link.searchParams.keys()), [
        "market",
        "intent",
        "set",
      ]);
      assert.equal(link.searchParams.get("market"), market);
      assert.equal(link.searchParams.get("intent"), intent);
      const raw = link.searchParams.get("set")!;
      const ids = [
        ...plan.items.map((i) => i.product.id),
        ...additions(extras).map((i) => i.id),
      ];
      assert.deepEqual(raw.split("."), ids);
      const shared = readSharedRoom(products, local, market, intent, raw)!;
      assert.equal(shared.plan.key, plan.key);
      assert.deepEqual(shared.extras, extras);
      assert.equal(shared.total, total / 100);
      assert(arrange(shared.room, shared.plan));
      const selected = extras.plant!;
      const revised = local.map((row) =>
        row.id === selected.id
          ? { ...row, price: (cents(row.price) + 100) / 100 }
          : row
      );
      assert.equal(
        readSharedRoom(products, revised, market, intent, raw)?.total,
        (total + 100) / 100
      );
      assert(
        !readSharedRoom(
          products,
          local.filter((row) => row.id !== selected.id),
          market,
          intent,
          raw
        )
      );
      assert(
        !readSharedRoom(
          products.filter((row) => row.id !== ids[0]),
          local,
          market,
          intent,
          raw
        )
      );
      for (const bad of [
        null,
        [raw],
        ids[0],
        ids.slice().reverse().join("."),
        ids[0] + "." + ids[0],
        raw + ".00000000",
        raw + "&width=140",
      ]) {
        assert(!readSharedRoom(products, local, market, intent, bad));
      }
      const duplicateKind = local.find(
        (row) => row.kind === "rug" && row.id !== extras.rug!.id
      );
      if (duplicateKind)
        assert(
          !readSharedRoom(
            products,
            local,
            market,
            intent,
            [...ids.slice(0, 2), extras.rug!.id, duplicateKind.id].join(".")
          )
        );
      sets++;
    }
  }
}
console.log(
  "Checked",
  sets,
  "local room shares, optional decor and price refresh"
);
