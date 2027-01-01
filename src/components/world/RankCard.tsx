import Link from "next/link";
import { useLocale } from "@/i18n";
import { Activity, score, Signal } from "@/rankings";
import { ValueRank } from "@/valueRank";
import { Alternative, current, Market, markets, Meta } from "@/world";
import { itemEvent } from "@/utils/ga";
import PriceTag from "@/components/PriceTag";
import { Photo, Save } from "./Shell";
import { Icon } from "./Icon";
import { descriptionLanguage } from "./Alternatives";

export type PickRow = {
  entry: Alternative;
  value?: ValueRank;
  signal?: Signal;
  activity?: Activity;
};

function CompareCost({ market, value }: { market: Market; value: ValueRank }) {
  const { t, locale, money, unit } = useLocale();
  const { basis, entry, other, price, otherPrice } = value;
  const measured = basis !== "pack";
  const offer = current(entry.product, market);
  const reference = current(other.product, market);
  const suffix = basis === "piece" ? t("single") : basis;
  const formatRate = (cost: number) => {
    if (!measured) return money({ key: market, price: cost });
    // Two decimal places can hide meaningful differences in cost per litre.
    const amount = cost.toLocaleString(locale, {
      maximumFractionDigits: Math.max(
        2,
        Math.min(6, 2 - Math.floor(Math.log10(cost)))
      ),
    });
    const symbol = markets[market].symbol;
    return (
      (locale === "de-DE" ? amount + " " + symbol : symbol + amount) +
      " / " +
      suffix
    );
  };
  return (
    <div className="rank-comparison">
      <div>
        <b>
          {t("lowerBy", t(measured ? "unitBasis" : "packPrice"), value.savings)}
        </b>
        <span>{formatRate(price)}</span>
      </div>
      <Link
        href={"/product/" + other.product.id + "?market=" + market}
        prefetch={false}
      >
        <a
          onClick={() =>
            itemEvent("select_item", other.product, reference, {
              item_list_id: "value_reference",
            })
          }
        >
          <span>
            {t("rankVs")} · {other.product.name}
          </span>
          <strong>
            {formatRate(otherPrice)} <Icon name="right" size={13} />
          </strong>
          <small lang={descriptionLanguage(market)}>
            {other.description}
            {reference.unit && " · " + unit(reference.unit)}
            {measured && " · " + money(reference)}
          </small>
        </a>
      </Link>
      {offer.price > reference.price && (
        <small className="rate-warning">{t("moreTotal")}</small>
      )}
    </div>
  );
}

export default function RankCard({
  row,
  market,
  meta,
  position,
}: {
  row: PickRow;
  market: Market;
  meta: Meta;
  position: number;
}) {
  const {
    entry: { product: p, description },
    signal,
    value,
    activity,
  } = row;
  const { t, money, locale, productLabel, terms, unit } = useLocale();
  const offer = current(p, market);
  const category = signal && "rank" in signal ? signal : undefined;
  const number = category ? category.rank : position;
  const name = market === "cn" && locale === "zh-CN" ? p.cnName : p.name;
  const source = value
    ? "value"
    : activity
    ? "popular_site"
    : signal
    ? "popular_ikea"
    : "featured";
  return (
    <article className="rank-card">
      <Link href={"/product/" + p.id + "?market=" + market} prefetch={false}>
        <a
          className="rank-link"
          onClick={() =>
            itemEvent("select_item", p, offer, { item_list_id: source })
          }
        >
          <div className="photo">
            <Photo product={p} priority={position <= 4} />
            {source !== "featured" && (
              <span className="rank-number" data-podium={number <= 3}>
                {category ? t("rankCategoryPosition", number) : "#" + number}
              </span>
            )}
          </div>
          <div className="rank-name">
            <h3>{name}</h3>
            <p lang={description ? descriptionLanguage(market) : undefined}>
              {description || productLabel(p)}
              {offer.unit && " · " + unit(offer.unit)}
            </p>
          </div>
          <div className="tile-price">
            <PriceTag offer={offer} value={money(offer)} />
            {terms(offer) && <small>{terms(offer)}</small>}
          </div>
        </a>
      </Link>
      <Save product={p} offer={offer} meta={meta} />
      {value && <CompareCost value={value} market={market} />}
      {signal && (
        <div className="rank-stat">
          <Icon name="award" size={17} />
          {"rank" in signal ? (
            <span lang="zh-CN">{signal.category}</span>
          ) : (
            t("rankReviewCount", signal.reviews.toLocaleString(locale))
          )}
        </div>
      )}
      {activity && (
        <div className="rank-stat">
          <Icon name="trend" size={18} />
          {t("rankPoints", score(activity))}
          <small>
            {t("rankActivity", activity.views, activity.saves, activity.clicks)}
          </small>
        </div>
      )}
    </article>
  );
}
