import { Market, markets, Offer, Product } from "../world";
import type { FurnitureFilter } from "../furniture";
import { countActivity } from "./popularity";
import { siteUrl } from "../const";

const id = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS;
export const pauseKey = "furniradar.analytics.paused";
let lastPage: string | undefined;
type EventParams = Record<string, unknown>;
declare global {
  interface Window {
    gtag?: (command: "event", action: string, params: EventParams) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

// Ignore filters, personal budgets, search terms, shared lists and fragments.
function location() {
  return window.location.origin + window.location.pathname;
}

function pageGroup() {
  const [, first = ""] = window.location.pathname
    .replace(/^\/(en|de-DE|ja)(?=\/|$)/, "")
    .split("/");
  if (["", "us", "gb", "de", "jp", "au"].includes(first)) return "catalog";
  if (["cn", "rooms"].includes(first)) return "china_guide";
  return [
    "ikea-ar",
    "room-studio",
    "furniture",
    "ideas",
    "rankings",
    "product",
    "budget",
    "category",
    "compare",
    "alternatives",
    "saved",
  ].includes(first)
    ? first
    : "other";
}

export function event(action: string, params: EventParams = {}) {
  if (
    !id ||
    typeof window === "undefined" ||
    window.location.origin !== siteUrl ||
    window[`ga-disable-${id}`] ||
    !window.gtag
  )
    return;
  window.gtag("event", action, {
    ...params,
    content_group: pageGroup(),
    page_location: location(),
    site_language: document.documentElement.lang,
  });
}

export function pageview() {
  const page = location();
  if (lastPage === page) return;
  event("page_view", {
    page_title: document.title,
    page_referrer: lastPage || document.referrer.split(/[?#]/)[0],
  });
  lastPage = page;
}

export type FurnitureAction =
  | "type"
  | "signal"
  | "sort"
  | "preview"
  | "fit"
  | "room"
  | "reset";

// The same filter object carries a search term, measurements and a price
// ceiling. Only send the public enumerations, even when a fit check is used.
export function furnitureFilter(
  market: Market,
  method: FurnitureAction,
  { room, kind, signal, sort, preview }: FurnitureFilter
) {
  event("furniture_filter", {
    market,
    method,
    room,
    category: kind || "all",
    signal: signal || "all",
    sort_order: sort,
    preview: !!preview,
  });
}

// GA4 ecommerce events use the actual local offer. The value is a listed
// price, never a sale, a user's price target or their shopping budget.
export function itemEvent(
  action: "select_item" | "view_item" | "add_to_wishlist" | "ikea_offer_click",
  product: Pick<Product, "id" | "name">,
  offer: Pick<Offer, "key" | "price">,
  extra: {
    item_list_id?: string;
    method?: string;
    placement?: string;
    market_count?: number;
  } = {}
) {
  if (action !== "select_item") {
    countActivity(
      offer.key,
      product.id,
      (
        {
          view_item: "view",
          add_to_wishlist: "save",
          ikea_offer_click: "click",
        } as const
      )[action]
    );
  }
  const item = {
    item_id: product.id,
    item_name: product.name,
    price: offer.price,
    ...(extra.item_list_id && { item_list_id: extra.item_list_id }),
  };
  event(action, {
    ...extra,
    market: offer.key,
    item_id: product.id,
    currency: markets[offer.key].currency,
    ...(action === "ikea_offer_click" && { price: offer.price }),
    value: offer.price,
    items: [item],
  });
}
