import { getPageData } from "@/utils/catalog";
export { default } from "@/components/Catalog";
export function getStaticProps({
  locale,
  defaultLocale,
}: {
  locale?: string;
  defaultLocale?: string;
}) {
  if (locale !== defaultLocale) return { notFound: true };
  return { props: getPageData("all") };
}
