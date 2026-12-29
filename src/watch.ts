import {
  marketDate,
  marketKeys,
  markets,
  Market,
  Meta,
  Offer,
  Product,
} from "./world";

// Targets and reference prices stay in the browser. One per market and item,
// independent of list quantity, display language and currency conversions.
export type Watch = {
  day: string;
  price: number;
  unit: string;
  currency: string;
  terms: string;
  target?: number;
};
type Watches = Record<string, Watch>;

export const watchKey = "furniradar.price-watches.v1";
export const watchId = (market: Market, id: string) => market + "/" + id;

function terms(offer: Offer) {
  return (offer.member ? "member" : "public") + "/" + (offer.expires || "");
}

function startingPrice(offer: Offer, meta: Meta): Watch {
  return {
    day: marketDate(offer.key, meta),
    price: offer.price,
    unit: offer.unit,
    currency: markets[offer.key].currency,
    terms: terms(offer),
  };
}

export function validTarget(amount: number, offer: Offer) {
  return (
    amount > 0 &&
    amount < offer.price &&
    (offer.key === "jp"
      ? Number.isInteger(amount)
      : Number(amount.toFixed(2)) === amount)
  );
}

export function watchStatus(
  watch: Watch,
  offer: Offer | undefined,
  meta: Meta
) {
  if (!offer) return "missing";
  const day = marketDate(offer.key, meta);
  if (
    watch.unit !== offer.unit ||
    watch.currency !== markets[offer.key].currency ||
    watch.terms !== terms(offer)
  )
    return "changed";
  // Never infer a drop across a missing snapshot or from a stale tab.
  if (watch.day > day || watch.day < (offer.comparableSince || day))
    return "gap";
  if (watch.target !== undefined && offer.price <= watch.target)
    return "reached";
  return offer.price < watch.price ? "drop" : "waiting";
}

function read(): Watches {
  const raw = window.localStorage.getItem(watchKey);
  let data;
  try {
    data = raw && JSON.parse(raw);
  } catch {
    return {};
  }
  const result: Watches = {};
  if (!data || typeof data !== "object") return result;
  for (const key of Object.keys(data)) {
    const value = data[key];
    if (
      /^[a-z]{2}\/s?\d{8}$/.test(key) &&
      value &&
      typeof value.day === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(value.day) &&
      Number.isFinite(value.price) &&
      value.price > 0 &&
      typeof value.currency === "string" &&
      typeof value.terms === "string" &&
      typeof value.unit === "string" &&
      (value.target === undefined ||
        (Number.isFinite(value.target) && value.target > 0))
    )
      result[key] = value;
  }
  return result;
}

export function readWatches(): Watches {
  try {
    return read();
  } catch {
    return {};
  }
}

// Read again before writing to preserve changes made in other tabs.
function update(edit: (items: Watches) => boolean) {
  try {
    const items = read();
    if (!edit(items)) return true;
    if (Object.keys(items).length)
      window.localStorage.setItem(watchKey, JSON.stringify(items));
    else window.localStorage.removeItem(watchKey);
    window.dispatchEvent(new Event(watchKey));
    return true;
  } catch {
    return false;
  }
}

export function rememberPrices(
  products: Product[],
  market: Market,
  meta: Meta
) {
  return update((items) => {
    let changed = false;
    for (const p of products) {
      const key = watchId(market, p.id);
      const offer = p.offers.find((o) => o.key === market);
      if (!items[key] && offer) {
        items[key] = startingPrice(offer, meta);
        changed = true;
      }
    }
    return changed;
  });
}

export function setPriceAlert(
  id: string,
  offer: Offer,
  meta: Meta,
  target?: number
) {
  if (target !== undefined && !validTarget(target, offer)) return false;
  return update((items) => {
    const key = watchId(offer.key, id);
    const old = items[key];
    const status = old && watchStatus(old, offer, meta);
    if (old?.day > marketDate(offer.key, meta)) throw Error("Stale snapshot");
    if (
      target === undefined ||
      !old ||
      status === "changed" ||
      status === "gap"
    )
      items[key] = startingPrice(offer, meta);
    items[key].target = target;
    return true;
  });
}

export function removePriceAlert(id: string, market: Market) {
  return update((items) => {
    const watch = items[watchId(market, id)];
    if (!watch?.target) return false;
    delete watch.target;
    return true;
  });
}

export function clearWatches(id: string) {
  return update((items) => {
    let changed = false;
    for (const market of marketKeys) {
      const key = watchId(market, id);
      if (items[key]) {
        delete items[key];
        changed = true;
      }
    }
    return changed;
  });
}
