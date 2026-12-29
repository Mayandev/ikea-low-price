import { PointerEvent, useState } from "react";
import { useLocale } from "@/i18n";
import { recentHistory } from "@/history";
import { event as track } from "@/utils/ga";
import { Observation, Offer } from "@/world";
import PriceTag from "../PriceTag";

export default function PriceHistory({
  rows,
  offer,
}: {
  rows: Observation[];
  offer: Offer;
}) {
  const { t, money, unit } = useLocale();
  const [days, setDays] = useState<30 | 90>(90);
  const history = recentHistory(rows, days);
  const { series, interrupted, hasLongRange } = history;
  const last = rows[rows.length - 1];
  const single = series.length === 1;
  const format = (price: number) => money({ key: offer.key, price });
  function terms(kind?: string) {
    if (kind === "FAM") return t("member");
    if (kind === "PMP") return t("promo");
    if (kind === "NLP") return t("newLow");
    return "";
  }

  return (
    <div className="price-history">
      <div className="history-quote">
        <div>
          {t(single ? "historyStarted" : "historyLatest")}
          <time>{last[0]}</time>
        </div>
        <div>
          {terms(last[2])}
          <PriceTag value={format(last[1])} />
          {offer.unit && <span>/ {unit(offer.unit)}</span>}
        </div>
      </div>
      {hasLongRange && (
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
        <Trend key={days} history={history} format={format} />
      )}
      {interrupted && <p className="fineprint">{t("historyBreak")}</p>}
      {rows.length > 1 && (
        <details
          className="price-log"
          onToggle={(e) => {
            if (e.currentTarget.open)
              track("open_price_log", { market: offer.key });
          }}
        >
          <summary>
            {t("historyLog")} ({rows.length})
          </summary>
          <div
            className="history"
            role="region"
            aria-label={t("history")}
            tabIndex={0}
          >
            {rows
              .slice()
              .reverse()
              .map(([day, price, kind, pack]) => (
                <div key={day}>
                  <time>{day}</time>
                  <span>
                    {terms(kind)} {format(price)}
                    {pack && " / " + unit(pack)}
                  </span>
                </div>
              ))}
          </div>
        </details>
      )}
    </div>
  );
}

function Trend({
  history: { series, low, high, average, lastDrop },
  format,
}: {
  history: ReturnType<typeof recentHistory>;
  format: (price: number) => string;
}) {
  const { t } = useLocale();
  const [focus, setFocus] = useState<number>();
  const end = series.length - 1;
  const [date, price] = series[end];
  const points = series.map(([, n], i) => ({
    x: +(6 + (i / end) * 408).toFixed(1),
    y: high === low ? 54 : +(10 + ((high - n) / (high - low)) * 88).toFixed(1),
  }));
  function inspect(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 420;
    setFocus(Math.max(0, Math.min(end, Math.round(((x - 6) / 408) * end))));
  }
  const cursor = Math.min(focus ?? end, end);
  const point = points[cursor];
  const [selectedDate, selectedPrice] = series[cursor];
  const summary =
    high === low
      ? t("historyFlat")
      : price === low
      ? t("historyAtLow")
      : t("historyAbove", format(price - low));

  return (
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
        <span>{t("historyCount", series.length)}</span>
        <span>
          <time>{selectedDate}</time> · {format(selectedPrice)}
        </span>
      </div>
      <svg
        viewBox="0 0 420 108"
        role="slider"
        tabIndex={0}
        aria-label={t("history")}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={cursor + 1}
        aria-valuetext={selectedDate + " " + format(selectedPrice)}
        onKeyDown={(e) => {
          if (e.key === "Home") setFocus(0);
          else if (e.key === "End") setFocus(end);
          else if (e.key === "ArrowRight" || e.key === "ArrowUp")
            setFocus(Math.min(cursor + 1, end));
          else if (e.key === "ArrowLeft" || e.key === "ArrowDown")
            setFocus(Math.max(cursor - 1, 0));
          else return;
          e.preventDefault();
        }}
        onPointerMove={inspect}
        onPointerDown={inspect}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setFocus(undefined);
        }}
      >
        <path
          d="M6 10H414 M6 54H414 M6 98H414"
          stroke="#c6d6eb"
          strokeDasharray="4 5"
        />
        <polyline
          points={points.map(({ x, y }) => x + "," + y).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {points.length <= 30 &&
          points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r="2.4" fill="currentColor" />
          ))}
        <path d={"M" + point.x + " 0v108"} stroke="currentColor" opacity=".4" />
        <circle
          cx={point.x}
          cy={point.y}
          r="5"
          stroke="white"
          strokeWidth="2"
          fill="currentColor"
        />
      </svg>
      <div>
        <time>{series[0][0]}</time>
        <time>{date}</time>
      </div>
      <p className="history-result">{summary}</p>
      {lastDrop && (
        <div className="history-drop">
          <span>
            {t("historyDrop")} <time>{lastDrop.day}</time>
          </span>
          <span>
            {format(lastDrop.before)} → {format(lastDrop.after)}
          </span>
        </div>
      )}
    </figure>
  );
}
