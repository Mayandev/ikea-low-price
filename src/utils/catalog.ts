import { existsSync, readFileSync } from "fs";
import catalog from "@/public/catalog.json";
import originals from "../../data/cn-originals.json";
import relations from "../../data/cn-related.json";
import { guides, Room } from "@/guides";
import type { RoomType } from "@/types";

type Category = {
  id: string;
  name: string;
  url: string;
  subCategories?: Category[];
};

const categories = new Map<string, Category>();
function indexCategories(items: Category[]) {
  for (const item of items) {
    categories.set(item.id, item);
    if (item.subCategories) indexCategories(item.subCategories);
  }
}
indexCategories(catalog);

const original = new Set(originals);

function thumbnail(image: string) {
  const path = "/featured/cn/" + image.split("/").pop();
  return existsSync("public" + path) ? path : image;
}

type Observation = [string, number, string, string];
type ChinaItem = {
  id: string;
  price: number;
  name: string;
  description: string;
  unit: string;
  image: string;
  rooms: string[];
  date: string;
  member: boolean;
  verified: boolean;
  expires: string;
  campaign: boolean;
};
const {
  china: productsData,
  history,
}: {
  china: { date: string; source: string; products: ChinaItem[] };
  history: Record<string, Observation[]>;
} = JSON.parse(readFileSync("data/.feed/display.json", "utf8"));
const related = new Map(Object.entries(relations));
const offers = new Map(
  productsData.products.filter((p) => p.verified).map((p) => [p.id, p])
);

function alternative(id: string) {
  const link = related.get(id);
  const item = link && offers.get(link.id);
  if (!link || !item) return null;
  const { name, description, price, unit, member } = item;
  return { ...link, name, description, price, unit, member };
}

// Only include changes and the last observation in the page payload.
function changes(id: string) {
  const rows = history["cn/" + id] || [];
  if (rows.length < 2) return [];
  return rows.filter(
    (row, i) =>
      !i ||
      i === rows.length - 1 ||
      row.slice(1).some((v, j) => v !== rows[i - 1][j + 1])
  );
}

function getProducts(room: RoomType) {
  return productsData.products
    .filter((p) => room === "all" || p.rooms.includes(room))
    .map(({ rooms, campaign, ...product }) => ({
      ...product,
      image: thumbnail(product.image),
      original: original.has(product.id),
      alternative: product.verified ? null : alternative(product.id),
      changes: changes(product.id),
    }))
    .sort(
      (a, b) => Number(b.verified) - Number(a.verified) || a.price - b.price
    );
}

// Only send fields needed by this page to the browser.
export function getPageData(room: RoomType) {
  const guide = room === "all" ? null : guides[room];
  return {
    room,
    products: getProducts(room),
    date: productsData.date,
    source: productsData.source,
    heading: guide?.title ?? "宜家低价好物",
    description:
      guide?.summary ??
      "在 IKEA Low Price 中国站按房间浏览宜家低价优选和旧站好物，查询人民币价格、商品尺寸和货号。",
    tips:
      guide?.tips.map(([id, text]) => {
        const item = categories.get(id);
        if (!item?.url.startsWith("https://www.ikea.cn/cn/zh/cat/")) {
          throw new Error("Unknown IKEA category: " + id);
        }
        return { name: item.name, url: item.url, text };
      }) ?? [],
    rooms:
      room === "all"
        ? (Object.keys(guides) as Room[]).map((key) => ({
            key,
            title: guides[key].title,
            summary: guides[key].summary,
          }))
        : [],
  };
}

export type PageData = ReturnType<typeof getPageData>;
