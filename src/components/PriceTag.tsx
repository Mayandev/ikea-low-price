import type { Offer } from "@/world";

// Only an official New Lower Price or a verified campaign can earn a sale
// ticket. A low-price collection, historic drop or calculated total cannot.
type PriceTerms = Pick<Offer, "lower" | "expires" | "member">;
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
    <strong className="price-tag" data-sale={sale || undefined}>
      {before && <sup>{before}</sup>}
      {amount}
      {after && <sup>{after}</sup>}
    </strong>
  );
}
