import { getListing } from "@/utils/worldData";
export { default } from "@/components/world/Discover";
export function getStaticProps() {
  return { props: getListing("compare") };
}
