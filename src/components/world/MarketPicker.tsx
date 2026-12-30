import { useLocale } from "@/i18n";
import { Market, marketKeys, markets } from "@/world";
import { Icon } from "./Icon";
import { Flag } from "./Shell";
import { event as track } from "@/utils/ga";

export default function MarketPicker({
  market,
  onChange,
  compact,
  all,
}: {
  market: Market;
  compact?: boolean;
  all?: { active: boolean; select: () => void };
  onChange: (key: Market) => void;
}) {
  const { t } = useLocale();
  return (
    <label className="market-picker">
      {compact ? (
        <Icon name="location" size={18} />
      ) : all?.active ? (
        <Icon name="globe" size={18} />
      ) : (
        <Flag code={market} />
      )}
      {all?.active ? t("allMarkets") : t(market)}
      {!compact && <Icon name="down" size={15} />}
      <select
        aria-label={t("market")}
        value={all?.active ? "all" : market}
        onChange={(event) => {
          if (all && event.target.value === "all") {
            track("select_market", { market: "all" });
            return all.select();
          }
          const key = event.target.value as Market;
          track("select_market", { market: key });
          onChange(key);
        }}
      >
        {all && <option value="all">{t("allMarkets")}</option>}
        {marketKeys.map((key) => (
          <option value={key} key={key}>
            {t(key)} · {markets[key].currency}
          </option>
        ))}
      </select>
    </label>
  );
}
