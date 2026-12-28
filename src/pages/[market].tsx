import { Market, marketKeys } from "@/world";
import { getListing } from "@/utils/worldData";
export { default } from "@/components/world/Discover";
import { languages } from "@/i18n";
export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      marketKeys
        .filter((key) => key !== "cn")
        .map((market) => ({ locale, params: { market } }))
    ),
    fallback: false,
  };
}
export function getStaticProps({ params }: { params: { market: Market } }) {
  return { props: getListing(params.market) };
}
