import type furnitureTypes from "../data/furniture-types.json";
import type { HistorySummary } from "./history";
import type { Budget } from "./budget";
import type { Size } from "./fit";
import departments from "../data/sections.json";
import international from "../data/markets.json";

export const markets = {
  cn: { name: "中国大陆", currency: "CNY", symbol: "¥" },
  ...international,
};
export type Market = keyof typeof markets;
export const marketKeys = Object.keys(markets) as Market[];
export type Section = Market | "all" | "compare" | "saved";
export type Observation = [string, number, string?, string?];
export type FurnitureKind = keyof typeof furnitureTypes;
export type Offer = {
  // Only regular listings carry a furniture kind. The same SKU can be
  // part of the low-price collection in a different market.
  family?: FurnitureKind;
  checked?: string;
  fresh?: boolean;
  bestseller?: boolean;
  // A storefront low-price ticket can accompany a regular price. It does
  // not imply a temporary discount or a change in the price history.
  lowPrice?: boolean;
  lower?: boolean;
  key: Market;
  price: number;
  cny: number;
  description?: string;
  unit: string;
  member?: boolean;
  expires?: string;
  history?: boolean;
  // Absent for a single observation. Compare saved prices only within this run.
  comparableSince?: string;
  added?: string;
  alternatives?: string[];
  drop?: { since: string; previous: number };
};
export function marketDate(key: Market, meta: Meta) {
  return key === "cn" ? meta.cnDate : meta.date;
}
export function offerDate(offer: Offer, meta: Meta) {
  return offer.checked || marketDate(offer.key, meta);
}
export function marketDates(key: Market, meta: Meta) {
  return Array.from(
    new Set(
      [marketDate(key, meta), meta.furniture?.[key]?.date].filter(Boolean)
    )
  )
    .sort()
    .join(" – ");
}
export function defaultMarket(locale?: string): Market {
  switch (locale) {
    case "en":
      return "us";
    case "ja":
      return "jp";
    case "de-DE":
      return "de";
    default:
      return "cn";
  }
}
export const isMarket = (value: unknown): value is Market =>
  marketKeys.includes(value as Market);

export const furniturePath = (market: Market, room = "all") =>
  "/furniture/" + market + (room === "all" ? "" : "/" + room);
export function marketLink(key: Market) {
  return key === "cn" ? "/?market=cn" : "/" + key;
}
export type Product = {
  id: string;
  size?: Size;
  render?: string;
  name: string;
  cnName?: string;
  cnDescription?: string;
  image: string;
  type: string;
  deType: string;
  category: string;
  label: string;
  offers: Offer[];
};
export type Meta = {
  furniture?: Partial<Record<Market, { date: string; count: number }>>;
  date: string;
  cnDate: string;
  started: Record<Market, string>;
  rateDate: string;
  rates: Record<string, number>;
  version: string;
};
export type Listing = {
  budget?: Budget;
  section: Section;
  meta: Meta;
  initial: Product[];
  variants?: Product[];
  seriesCount?: number;
  hasHistory?: boolean;
  total: number;
};
export type Alternative = {
  product: Product;
  description: string;
};
export type Detail = {
  socialImage?: string;
  product: Product;
  meta: Meta;
  related: Product[];
  sources: {
    key: Market;
    studio?: string;
    url: string;
    description: string;
    history: HistorySummary;
    alternatives: Alternative[];
  }[];
};
export const perPage = 20;
export function inSection(p: Product, section: Section, saved: string[] = []) {
  if (section === "saved") return saved.includes(p.id);
  if (section === "compare") return p.offers.length > 1;
  return section === "all" || p.offers.some((o) => o.key === section);
}
export function current(p: Product, section: Section) {
  return p.offers.find((o) => o.key === section) || p.offers[0];
}
// IKEA prefixes combination URLs with "s". The article number on the
// product page and in the store still consists of eight digits.
export const articleNumber = (id: string) => id.replace(/^s(?=\d{8}$)/, "");
export const formatId = (id: string) =>
  articleNumber(id).replace(/^(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3");
export const normalize = (q: string) =>
  q
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f.\s-]/g, "");

export { departments };
export type Department = keyof typeof departments;
export const departmentKeys = Object.keys(departments) as Department[];
export const departmentKey = (category: string) =>
  departmentKeys.find((k) => departments[k] === category) || "all";
export function departmentPath(category: string) {
  return "/category/" + departmentKey(category);
}
