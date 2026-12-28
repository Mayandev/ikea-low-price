import { getDetail, productIds } from "@/utils/worldData";
export { default } from "@/components/world/Details";
import { languages } from "@/i18n";
export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      productIds.map((id) => ({ locale, params: { id } }))
    ),
    fallback: false,
  };
}
export function getStaticProps({ params }: { params: { id: string } }) {
  return { props: getDetail(params.id) };
}
