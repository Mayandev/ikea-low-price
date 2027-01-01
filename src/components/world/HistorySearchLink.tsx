import Link from "next/link";
import { productMatcher } from "@/catalogSearch";
import { useLocale } from "@/i18n";
import { localQuery } from "@/localFilters";
import type { Product, Section } from "@/world";

export default function HistorySearchLink({
  section,
  query,
  catalog,
}: {
  section: Section;
  query?: string;
  catalog?: Product[];
}) {
  const { locale } = useLocale();
  const q = query?.trim();
  if (section !== "cn" || locale !== "zh-CN" || !q || !catalog?.length)
    return null;

  // A room, budget or size filter can hide a current item.
  if (catalog.some(productMatcher(q, section))) return null;
  return (
    <Link href={{ pathname: "/cn", query: localQuery({ q }) }} prefetch={false}>
      查找历史商品 →
    </Link>
  );
}
