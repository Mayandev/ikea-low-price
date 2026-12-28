// Keep the localized separators and currency position supplied by the formatter.
export default function PriceTag({ value }: { value: string }) {
  const [, before, amount, after] = value.match(/^(\D*)([\d.,]+)(\D*)$/) || [
    "",
    "",
    value,
    "",
  ];
  return (
    <strong className="price-tag">
      {before && <sup>{before}</sup>}
      {amount}
      {after && <sup>{after}</sup>}
    </strong>
  );
}
