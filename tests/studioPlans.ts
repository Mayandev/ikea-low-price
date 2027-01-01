import { strict as assert } from "assert";
import { existsSync, readFileSync } from "fs";
import colors from "../data/studio-palette.json";
import { arrange, fitsAt, sampleRoom } from "../src/studioRoom";
import { cents } from "../src/planning";
import {
  Intent,
  availableIntents,
  StudioOptions,
  studioMinimum,
  studioPieces,
  studioPlans,
  studioStarter,
} from "../src/studioPlans";
import { marketKeys, Product } from "../src/world";

const products: Product[] = JSON.parse(
  readFileSync("public/market-index.json", "utf8")
);
const intents: Intent[] = ["lounge", "bedroom", "work", "dining", "storage"];
const random = () => 0.5;
assert.equal(
  studioStarter(products, "cn", "unknown", () => true),
  undefined
);
for (const market of marketKeys) {
  const expanded = products.some((p) =>
    p.offers.some((o) => o.key === market && o.family)
  );
  const supported = availableIntents(products, market);
  assert(supported.includes("lounge"));
  if (expanded) assert.deepEqual(supported, intents);
  for (const intent of intents) {
    const options = { market, intent, budget: 100000, random };
    const min = studioMinimum(products, market, intent);
    if (!supported.includes(intent)) {
      assert.equal(min, undefined);
      assert.deepEqual(studioPlans(products, options), []);
      continue;
    }
    assert.ok(min, `No ${intent} combinations in ${market}`);
    assert.deepEqual(
      studioPlans(products, { ...options, budget: (cents(min) - 1) / 100 }),
      []
    );
    assert.equal(
      studioPlans(products, { ...options, budget: min })[0].total,
      min
    );
    const plans = studioPlans(products, options);
    if (expanded) {
      const budget = {
        cn: 1000,
        us: 300,
        gb: 250,
        jp: 35000,
        au: 400,
        de: 250,
      }[market];
      const local = studioPlans(products, {
        ...options,
        budget,
        accept: (p) => !!arrange(sampleRoom, p),
      });
      assert(local.length > 0, market + " no affordable plan for " + intent);
      const id = local[0].items[0].product.id;
      const accept = (p: typeof local[number]) => !!arrange(sampleRoom, p);
      const anchor = studioStarter(products, market, id, accept)!;
      assert(anchor, market + " missing starter " + id);
      assert(anchor.minimum <= anchor.example);
      const startingOptions = {
        ...options,
        intent: anchor.intent,
        locked: [id],
        budget: anchor.example,
        accept,
      };
      const batch = studioPlans(products, startingOptions);
      assert(
        batch.length > 0 &&
          batch.every(
            (plan) =>
              plan.total <= anchor.example &&
              plan.items.some((piece) => piece.product.id === id)
          )
      );
      const next = studioPlans(products, {
        ...startingOptions,
        exclude: batch.map((plan) => plan.key),
      });
      assert(
        next.every(
          (plan) =>
            !batch.some((first) => first.key === plan.key) &&
            plan.items.some((piece) => piece.product.id === id)
        )
      );
      const anchored = studioPlans(products, {
        market,
        intent: anchor.intent,
        locked: [id],
        budget: anchor.minimum,
        accept,
        random,
      });
      assert(
        anchored.length > 0 &&
          anchored.every(
            (plan) =>
              plan.total <= anchor.minimum &&
              plan.items.some((item) => item.product.id === id)
          )
      );
      assert.equal(
        studioStarter(products, market, id, () => false),
        undefined
      );
      for (const plan of local) {
        const layout = arrange(sampleRoom, plan)!;
        assert(
          plan.total <= budget &&
            layout.every((p) => fitsAt(sampleRoom, p, layout))
        );
        assert(
          plan.items.every((p) => !["FEJAN", "TÄRNÖ"].includes(p.product.name))
        );
        if (intent === "bedroom") {
          assert.equal(plan.items[0].role, "bed");
          assert(
            layout[0].turn % 2 === 0
              ? layout[1].z < layout[0].z
              : layout[1].x < layout[0].x
          );
        }
        if (intent === "work") assert.equal(plan.items[0].role, "desk");
        if (intent === "lounge" && plan.items[1].role === "coffee") {
          assert(
            layout[0].turn % 2 === 0
              ? layout[1].x === layout[0].x
              : layout[1].z === layout[0].z
          );
        }
      }
    }
    const exclude = plans.map((plan) => plan.key);
    assert(plans.length > 0 && plans.length <= 3);
    assert.equal(new Set(exclude).size, expanded ? 3 : plans.length);
    for (const { items, total } of plans) {
      assert.ok(items.length === 2 || items.length === 3);
      assert.equal(
        new Set(items.map((item) => item.product.name)).size,
        items.length
      );
      const cost = items.reduce((sum, { product, price }) => {
        const offer = product.offers.find((o) => o.key === market);
        assert.ok(offer && !offer.member && !offer.expires);
        assert.equal(price, offer.price);
        return sum + cents(price);
      }, 0);
      assert.equal(total, cost / 100);
      assert.ok(total <= options.budget);
    }
    const locked = [plans[0].items[0].product.id];
    const next = studioPlans(products, { ...options, exclude, locked });
    for (const plan of next) {
      assert.ok(!exclude.includes(plan.key));
      assert.ok(plan.items.some((item) => item.product.id === locked[0]));
    }
  }
}

function article(id: string, name: string, price: number): Product {
  return {
    id,
    name,
    label: "",
    image: "",
    category: "",
    type: "",
    deType: "",
    offers: [{ key: "cn", price, unit: "", cny: price }],
  };
}
const options: StudioOptions = {
  market: "cn",
  intent: "lounge",
  budget: 1000,
  random,
};
const blue = article("00488821", "GLOSTAD", 699);
const grey = article("10489009", "GLOSTAD", 699);
const table = article("80576319", "KNARREVIK", 49.99);
const shelf = article("10483880", "BAGGEBO", 199);
const room = [blue, grey, table, shelf];
const [first] = studioPlans(room, {
  ...options,
  palette: [colors["00488821"]],
});
assert.deepEqual(
  first.items.map((item) => item.product),
  [blue, table, shelf]
);
assert.equal(first.total, 947.99);
// Even a random tie-break in the opposite direction should keep an exact
// room colour match ahead of another finish of the same sofa.
let drawn = 0;
assert.equal(
  studioPlans(room, {
    ...options,
    palette: [colors["00488821"]],
    random: () => (drawn++ < 2 ? 0 : 0.999),
  })[0].items[0].product,
  blue
);
assert.equal(
  studioPlans(room, { ...options, palette: [colors["10489009"]] })[0].items[0]
    .product,
  grey
);
assert.equal(
  studioPlans(room, { ...options, brightness: 1 })[0].items[0].product,
  grey
);
const locked = [table.id, shelf.id];
assert.equal(studioMinimum(room, "cn", "lounge"), 748.99);
assert.equal(studioMinimum(room, "cn", "lounge", { locked }), 947.99);
assert.equal(
  studioMinimum(room, "cn", "lounge", {
    accept: (plan) => plan.items.length === 3,
  }),
  947.99
);
assert.equal(
  studioMinimum(room, "cn", "lounge", {
    locked,
    accept: (plan) => plan.items.length === 2,
  }),
  undefined
);
assert.equal(
  studioMinimum(room, "cn", "lounge", { locked: ["missing"] }),
  undefined
);
const reroll = studioPlans(room, { ...options, locked, exclude: [first.key] });
assert.equal(reroll.length, 1);
assert.deepEqual(
  reroll[0].items.map((item) => item.product),
  [grey, table, shelf]
);
assert.deepEqual(
  studioPlans(room, {
    ...options,
    locked,
    exclude: [first.key, reroll[0].key],
  }),
  []
);
assert.deepEqual(
  studioPlans(room, { ...options, locked: [blue.id, grey.id] }),
  []
);
assert.deepEqual(studioPlans(room, { ...options, locked: ["missing"] }), []);
assert.deepEqual(studioPlans(room, { ...options, accept: () => false }), []);
const narrow = studioPlans(room, {
  ...options,
  accept: (plan) => plan.items.length <= 2,
});
assert.equal(narrow.length, 2);
assert.ok(narrow.every((plan) => plan.items.length === 2));
assert.equal(
  studioMinimum([blue, { ...table, name: blue.name }], "cn", "lounge"),
  undefined
);

const pair = [
  article(blue.id, blue.name, 0.1),
  article(table.id, table.name, 0.2),
];
assert.equal(studioPlans(pair, { ...options, budget: 0.3 })[0].total, 0.3);
for (const budget of [NaN, Infinity, -1, 0, 0.29, 0.299]) {
  assert.deepEqual(studioPlans(pair, { ...options, budget }), []);
}
assert.deepEqual(studioPlans(room, { ...options, market: "us" }), []);
const offer = blue.offers[0];
for (const replacement of [
  { member: true },
  { expires: "2000-01-01" },
  { price: NaN },
  { price: 0 },
  { price: -1 },
]) {
  const unavailable = { ...blue, offers: [{ ...offer, ...replacement }] };
  assert.deepEqual(studioPieces([unavailable], "cn"), []);
}
assert.deepEqual(studioPieces([article("00000000", blue.name, 10)], "cn"), []);

for (const [model, color] of Object.entries(colors)) {
  assert.match(color, /^#[a-f0-9]{6}$/i);
  assert.ok(
    existsSync(`public/studio/pieces/${model}.webp`),
    `Missing studio image for ${model}`
  );
}
