import { PointerEvent, useState } from "react";
import { useLocale } from "@/i18n";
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
  const [focus, setFocus] = useState<number>();
  const last = rows[rows.length - 1];
  // The chart compares like with like. The table retains every observed offer.
  const comparable = rows.filter(
    (row) => row[2] === last[2] && row[3] === last[3]
  );
  const format = (price: number) => money({ ...offer, price });
  if (rows.length === 1)
    return (
      <>
        <div className="history">
          <div>
            <time>{last[0]}</time>
            <PriceTag value={format(last[1])} />
          </div>
        </div>
        <p className="fineprint">{t("once")}</p>
      </>
    );
  const prices = comparable.map((r) => r[1]);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const start = Date.parse(comparable[0][0]);
  const duration = Date.parse(last[0]) - start;
  const points = comparable.map(([day, price]) => ({
    day,
    price,
    x: 6 + ((Date.parse(day) - start) / (duration || 1)) * 408,
    y: high === low ? 54 : 10 + ((high - price) / (high - low)) * 88,
  }));
  function inspect(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 420;
    setFocus(
      points.reduce(
        (best, p, i) =>
          Math.abs(p.x - x) < Math.abs(points[best].x - x) ? i : best,
        0
      )
    );
  }
  const cursor = focus ?? points.length - 1;
  const point = points[cursor];
  const line = points
    .map((p, i) => {
      const gap =
        i === 0 ||
        Date.parse(p.day) - Date.parse(points[i - 1].day) > 14 * 86400000;
      return (gap ? "M" : "L") + p.x + " " + p.y;
    })
    .join(" ");
  return (
    <>
      {points.length > 1 && (
        <figure className="price-chart">
          <figcaption>
            <span>
              {t("lowRecord")}
              <b>{format(low)}</b>
            </span>
            <span>
              {t("highRecord")}
              <b>{format(high)}</b>
            </span>
            <span>
              {point.day}
              <b>{format(point.price)}</b>
            </span>
          </figcaption>
          <svg
            viewBox="0 0 420 108"
            role="slider"
            tabIndex={0}
            aria-label={t("history")}
            aria-valuemin={1}
            aria-valuemax={points.length}
            aria-valuenow={cursor + 1}
            aria-valuetext={point.day + " " + format(point.price)}
            onKeyDown={(e) => {
              if (e.key === "Home") setFocus(0);
              else if (e.key === "End") setFocus(points.length - 1);
              else if (e.key === "ArrowRight" || e.key === "ArrowUp")
                setFocus(Math.min(cursor + 1, points.length - 1));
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
              stroke="#d4dfec"
              strokeDasharray="4 5"
            />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            {points.map((p) => (
              <circle
                key={p.day}
                cx={p.x}
                cy={p.y}
                r="2.4"
                fill="currentColor"
              />
            ))}
            <path
              d={"M" + point.x + " 0v108"}
              stroke="currentColor"
              opacity=".4"
            />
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
            <time>{points[0].day}</time>
            <span>{t("observations", points.length)}</span>
            <time>{last[0]}</time>
          </div>
          <p className="fineprint">{t("comparable")}</p>
        </figure>
      )}
      {points.length === 1 && (
        <p className="fineprint">{t("differentTerms")}</p>
      )}
      <details className="price-log">
        <summary>
          {t("records")} ({rows.length})
        </summary>
        <div className="history">
          {rows
            .slice()
            .reverse()
            .map(([day, price, kind, pack]) => (
              <div key={day}>
                <time>{day}</time>
                <span>
                  {kind === "FAM"
                    ? t("member")
                    : kind === "PMP"
                    ? t("promo")
                    : kind === "NLP"
                    ? t("newLow")
                    : ""}{" "}
                  {format(price)}
                  {pack && " / " + unit(pack)}
                </span>
              </div>
            ))}
        </div>
      </details>
    </>
  );
}
