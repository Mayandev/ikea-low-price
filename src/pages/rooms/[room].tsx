import { guides, Room } from "@/guides";
import { getPageData } from "@/utils/catalog";

export { default } from "@/components/Catalog";

export function getStaticPaths() {
  return {
    paths: Object.keys(guides).map((room) => ({ params: { room } })),
    fallback: false,
  };
}

export function getStaticProps({ params }: { params: { room: Room } }) {
  return { props: getPageData(params.room) };
}
