import { useState } from "react";
import { useLocale } from "@/i18n";
import type { HistorySummary } from "@/history";
import { event as track } from "@/utils/ga";
import { Offer } from "@/world";
import PriceTag from "../PriceTag";

export default function PriceHistory({
  summary,
  offer,
}: {
  summary: HistorySummary;
  offer: Offer;
}) {
  const { t, money, unit } = useLocale();
  const [days, setDays] = useState<30 | 90>(90);
  const history = days === 30 && summary.short ? summary.short : summary.long;
  const { interrupted, count, low, high, average, lastDrop } = history;
  const single = count === 1;
  const format = (price: number) => money({ key: offer.key, price });
  function terms(kind?: string) {
    if (kind === "FAM") return t("member");
    if (kind === "PMP") return t("promo");
    if (kind === "NLP") return t("newLow");
    return "";
  }

  const result =
    high === low
      ? t("historyFlat")
      : offer.price === low
      ? t("historyAtLow")
      : t("historyAbove", format(offer.price - low));
  return (
    <div className="price-history">
      <div className="history-quote">
        <div>
          {t(single ? "historyStarted" : "historyLatest")}
          <time>{summary.date}</time>
        </div>
        <div>
          {terms(summary.kind)}
          <PriceTag offer={offer} value={format(offer.price)} />
          {offer.unit && <span>/ {unit(offer.unit)}</span>}
        </div>
      </div>
      {summary.short && (
        <div
          className="history-ranges"
          role="group"
          aria-label={t("historyRange")}
        >
          {([30, 90] as const).map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={days === range}
              onClick={() => {
                if (days === range) return;
                setDays(range);
                track("select_history_range", {
                  market: offer.key,
                  days: range,
                });
              }}
            >
              {t("historyDays", range)}
            </button>
          ))}
        </div>
      )}
      {single ? (
        <p className="fineprint">{t("historyDaily")}</p>
      ) : (
        <figure className="price-chart">
          <figcaption aria-live="polite">
            <span>
              {t("lowRecord")}
              <b>{format(low)}</b>
            </span>
            <span>
              {t("historyMean")}
              <b>{format(average)}</b>
            </span>
            <span>
              {t("highRecord")}
              <b>{format(high)}</b>
            </span>
          </figcaption>
          <div className="history-inspect">
            <span>{t("historyCount", count)}</span>
            <span>{result}</span>
          </div>
          {lastDrop && (
            <div className="history-drop">
              <span>{t("historyDrop")}</span>
              <span>
                {format(lastDrop.before)} → {format(lastDrop.after)}
              </span>
            </div>
          )}
        </figure>
      )}
      {interrupted && <p className="fineprint">{t("historyBreak")}</p>}
    </div>
  );
}
