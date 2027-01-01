import type { Offer } from "@/world";

// The local IKEA price marker is independent of sales. Never infer a
// ticket from a collection, a historic drop, a low amount or a total.
type PriceTerms = Pick<Offer, "lowPrice" | "lower" | "expires" | "member">;
export default function PriceTag({
  value,
  offer,
}: {
  value: string;
  offer?: PriceTerms;
}) {
  const sale = !!(offer?.lower || offer?.expires || offer?.member);
  const [, before, amount, after] = value.match(/^(\D*)([\d.,]+)(\D*)$/) || [
    "",
    "",
    value,
    "",
  ];
  return (
    <strong
      className="price-tag"
      data-sale={sale || undefined}
      data-low-price={(!sale && offer?.lowPrice) || undefined}
    >
      {before && <sup>{before}</sup>}
      {amount}
      {after && <sup>{after}</sup>}
    </strong>
  );
}
