import type { Offer } from "@/world";

// The local IKEA price marker is independent of sales. Never infer a
// ticket from a collection, a historic drop, a low amount or a total.
type PriceTerms = Pick<Offer, "lowPrice" | "lower" | "expires" | "member">;

export function priceTicket(offer?: PriceTerms) {
  if (offer?.lower || offer?.expires || offer?.member) return "sale";
  return offer?.lowPrice ? "low" : undefined;
}

export default function PriceTag({
  value,
  offer,
}: {
  value: string;
  offer?: PriceTerms;
}) {
  const ticket = priceTicket(offer);
  const [, before, amount, after] = value.match(/^(\D*)([\d.,]+)(\D*)$/) || [
    "",
    "",
    value,
    "",
  ];
  return (
    <strong
      className="price-tag"
      data-sale={ticket === "sale" || undefined}
      data-low-price={ticket === "low" || undefined}
    >
      {before && <sup>{before}</sup>}
      {amount}
      {after && <sup>{after}</sup>}
    </strong>
  );
}
