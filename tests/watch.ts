import { strict as assert } from "assert";
import {
  clearWatches,
  readWatches,
  rememberPrices,
  removePriceAlert,
  setPriceAlert,
  validTarget,
  watchId,
  watchKey,
  watchStatus,
} from "../src/watch";
import type { Meta, Offer, Product } from "../src/world";

const id = "01234567",
  second = "s01234567";
const meta = { cnDate: "2026-12-22", date: "2026-12-23" } as Meta;
const later = { ...meta, cnDate: "2026-12-23" };
const cn: Offer = { key: "cn", price: 10, cny: 10, unit: "2 件装" };
const jp: Offer = { ...cn, key: "jp", price: 150 };
const newOffer = { ...cn, price: 7.99, comparableSince: meta.cnDate };
const products = [
  { id, offers: [jp, cn] },
  { id: second, offers: [jp] },
] as Product[];

for (const price of [0, -1, 10, 10.01, 9.999, Infinity, NaN])
  assert(!validTarget(price, cn));
assert(validTarget(0.01, cn));
assert(validTarget(9.99, cn));
assert(!validTarget(20.5, jp));
assert(validTarget(20, jp));

const cnKey = watchId("cn", id);
const jpKey = watchId("jp", id);
let storage: string | null = null;
let updates = 0;
// The PR runner on Node 14 has no DOM event constructors.
const stubEvent = typeof Event === "undefined";
if (stubEvent)
  Object.defineProperty(globalThis, "Event", {
    configurable: true,
    value: class {
      constructor(readonly type: string) {}
    },
  });
const browser = {
  dispatchEvent(event: Event) {
    if (event.type === watchKey) updates++;
  },
  localStorage: {
    getItem: () => storage,
    setItem: (_: string, raw: string) => {
      storage = raw;
    },
    removeItem: () => {
      storage = null;
    },
  },
};
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: browser,
});
try {
  // Legacy favorites only get a reference on the first day we have a local offer.
  storage = "invalid";
  assert.deepEqual(readWatches(), {});
  assert(rememberPrices(products, "cn", meta));
  assert.deepEqual(Object.keys(readWatches()), [cnKey]);
  assert.equal(readWatches()[cnKey].day, meta.cnDate);
  assert(rememberPrices(products, "cn", later));
  assert.equal(updates, 1);
  assert.equal(readWatches()[cnKey].day, meta.cnDate);
  assert.equal(watchStatus(readWatches()[cnKey], newOffer, later), "drop");

  assert(setPriceAlert(id, cn, meta, 9));
  assert(setPriceAlert(id, cn, meta, 7.99));
  assert(setPriceAlert(id, jp, meta, 120));
  assert(rememberPrices(products, "jp", meta));
  assert.equal(readWatches()[jpKey].day, meta.date);
  assert.equal(readWatches()[jpKey].target, 120);
  const saved = readWatches()[cnKey];
  assert.equal(saved.target, 7.99);
  assert.equal(watchStatus(saved, cn, meta), "waiting");
  assert.equal(watchStatus(saved, newOffer, later), "reached");
  assert.equal(watchStatus(saved, { ...newOffer, price: 8 }, later), "drop");
  assert.equal(watchStatus(saved, undefined, later), "missing");
  assert.equal(
    watchStatus(saved, { ...newOffer, comparableSince: undefined }, later),
    "gap"
  );
  assert.equal(
    watchStatus(saved, { ...newOffer, comparableSince: later.cnDate }, later),
    "gap"
  );
  assert.equal(
    watchStatus(saved, newOffer, { ...meta, cnDate: "2026-12-21" }),
    "gap"
  );
  for (const offer of [
    { ...newOffer, unit: "3 件装" },
    { ...newOffer, member: true },
    { ...newOffer, expires: "2027-01-01" },
    { ...newOffer, key: "jp" as const },
  ])
    assert.equal(watchStatus(saved, offer, later), "changed");

  // Cancelling a target keeps the automatic baseline. A reset restarts tracking.
  assert(removePriceAlert(id, "cn"));
  assert.equal(readWatches()[cnKey].target, undefined);
  assert.equal(watchStatus(readWatches()[cnKey], newOffer, later), "drop");
  assert(setPriceAlert(id, newOffer, later));
  assert.equal(readWatches()[cnKey].price, 7.99);
  assert.equal(setPriceAlert(id, cn, meta, 7), false);
  assert.equal(readWatches()[cnKey].day, later.cnDate);
  assert.equal(readWatches()[jpKey].target, 120);
  // A changed pack can be watched only after explicitly setting a new reference.
  const revised = { ...newOffer, unit: "5 件装" };
  assert(setPriceAlert(id, revised, later, 6));
  assert.equal(readWatches()[cnKey].unit, "5 件装");
  assert.equal(watchStatus(readWatches()[cnKey], revised, later), "waiting");
  assert.equal(setPriceAlert(id, revised, later, 7.99), false);
  assert.equal(readWatches()[cnKey].target, 6);

  // A malformed record must not prevent updates to valid watches.
  storage = JSON.stringify({ ...readWatches(), "de/12345678": { day: "x" } });
  assert.equal(readWatches()["de/12345678"], undefined);
  assert.equal(readWatches()[jpKey].target, 120);
  assert(clearWatches(id));
  assert.deepEqual(Object.keys(readWatches()), [watchId("jp", second)]);
  assert(clearWatches(second));
  assert.equal(storage, null);

  // Failure must be visible to the UI, not reported as a successful alert.
  Object.defineProperty(browser, "localStorage", {
    get() {
      throw Error("denied");
    },
  });
  assert.deepEqual(readWatches(), {});
  assert.equal(setPriceAlert(id, cn, meta, 9), false);
  assert.equal(rememberPrices(products, "cn", meta), false);
} finally {
  Reflect.deleteProperty(globalThis, "window");
  if (stubEvent) Reflect.deleteProperty(globalThis, "Event");
}
