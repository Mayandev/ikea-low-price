import { useLocale } from "@/i18n";
import { Market } from "@/world";
import { unitPrice } from "@/unitPrice";

export type Rate = ReturnType<typeof unitPrice>;

export default function UnitRate({
  market,
  rate,
}: {
  market: Market;
  rate: Rate;
}) {
  const { money } = useLocale();
  if (!rate) return null;
  return (
    <small className="unit-rate">
      ≈ {money({ key: market, price: rate.price })} / {rate.unit}
    </small>
  );
}
