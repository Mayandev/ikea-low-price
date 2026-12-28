import { useLocale } from "@/i18n";
import { Market, marketKeys, markets } from "@/world";
import { Icon } from "./Icon";
import { Flag } from "./Shell";
import { event as track } from "@/utils/ga";

export default function MarketPicker({
  market,
  onChange,
}: {
  market: Market;
  onChange: (key: Market) => void;
}) {
  const { t } = useLocale();
  return (
    <label className="market-picker">
      <Flag code={market} />
      {t(market)}
      <Icon name="down" size={15} />
      <select
        aria-label={t("market")}
        value={market}
        onChange={(event) => {
          const key = event.target.value as Market;
          track("select_market", { market: key });
          onChange(key);
        }}
      >
        {marketKeys.map((key) => (
          <option value={key} key={key}>
            {t(key)} · {markets[key].currency}
          </option>
        ))}
      </select>
    </label>
  );
}
