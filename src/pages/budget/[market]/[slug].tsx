import { collections } from "@/budget";
import { languages } from "@/i18n";
import { getListing } from "@/utils/worldData";

export { default } from "@/components/world/Discover";

export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      collections.map(({ market, slug }) => ({
        locale,
        params: { market, slug },
      }))
    ),
    fallback: false,
  };
}
export function getStaticProps({
  params,
}: {
  params: { market: string; slug: string };
}) {
  const budget = collections.find(
    (b) => b.market === params.market && b.slug === params.slug
  );
  if (!budget) return { notFound: true };
  return { props: getListing(budget.market, undefined, budget) };
}
