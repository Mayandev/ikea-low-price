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

type ChinaItem = {
  id: string;
  price: number;
  name: string;
  description: string;
  unit: string;
  image: string;
  rooms: string[];
  date: string;
  lowPrice?: boolean;
  member: boolean;
  verified: boolean;
  expires: string;
  campaign: boolean;
};
const {
  china: productsData,
}: {
  china: { date: string; source: string; products: ChinaItem[] };
} = JSON.parse(readFileSync("data/.feed/display.json", "utf8"));
const related = new Map(Object.entries(relations));
const offers = new Map(
  productsData.products.filter((p) => p.verified).map((p) => [p.id, p])
);

function alternative(id: string) {
  const link = related.get(id);
  const item = link && offers.get(link.id);
  if (!link || !item) return null;
  const { name, description, price, unit, member, expires } = item;
  return {
    ...link,
    name,
    description,
    price,
    unit,
    member,
    expires,
    ...(item.lowPrice && { lowPrice: true }),
  };
}

function getProducts(room: RoomType) {
  return (
    productsData.products
      .filter((p) => room === "all" || p.rooms.includes(room))
      // Keep collection-only fields out of the legacy guide and room payloads.
      .map((product) => ({
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price,
        unit: product.unit,
        ...(product.lowPrice && { lowPrice: true }),
        member: product.member,
        expires: product.expires,
        date: product.date,
        verified: product.verified,
        image: thumbnail(product.image),
        original: original.has(product.id),
        alternative: product.verified ? null : alternative(product.id),
        campaign: product.campaign,
      }))
      .sort(
        (a, b) => Number(b.verified) - Number(a.verified) || a.price - b.price
      )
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
