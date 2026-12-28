import { getListing } from "@/utils/worldData";
export { default } from "@/components/world/Discover";
export function getStaticProps({ locale }: { locale?: string }) {
  return { props: getListing("all", locale) };
}
