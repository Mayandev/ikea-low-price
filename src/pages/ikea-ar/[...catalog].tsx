import { languages } from "@/i18n";
import { arRoutes, getArCatalog } from "@/utils/worldData";

export { default } from "../ikea-ar";

export function getStaticPaths() {
  const paths = languages.flatMap((locale) =>
    arRoutes.map(({ path }) => ({
      locale,
      params: { catalog: path.split("/").slice(2) },
    }))
  );
  return { paths, fallback: false };
}

export function getStaticProps({ params }: { params: { catalog: string[] } }) {
  const path = "/ikea-ar/" + params.catalog.join("/");
  const catalog = arRoutes.find((route) => route.path === path);
  if (!catalog) return { notFound: true };
  return { props: { ...getArCatalog(catalog.market), catalog } };
}
