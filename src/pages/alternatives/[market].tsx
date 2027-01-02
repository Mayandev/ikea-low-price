import { rankPath } from "@/rankings";
import UnitRate, { Rate } from "@/components/world/UnitRate";
import { compareUnitPrices, unitPrice } from "@/unitPrice";
import { useRouter } from "next/router";
import Link from "next/link";
import { useState } from "react";
import { useSearchAnalytics } from "@/components/world/useSearchAnalytics";
import { useMarket } from "@/components/world/useMarket";
import { Footer, Header, Photo, Save, Seo } from "@/components/world/Shell";
import { descriptionLanguage } from "@/components/world/Alternatives";
import MarketPicker from "@/components/world/MarketPicker";
import PriceTag from "@/components/PriceTag";
import { getAlternatives } from "@/utils/worldData";
import { languages, useLocale } from "@/i18n";
import {
  Alternative,
  Meta,
  current,
  Market,
  marketKeys,
  marketDates,
  normalize,
} from "@/world";
import { event as track } from "@/utils/ga";
import { Icon } from "@/components/world/Icon";

export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      marketKeys.map((market) => ({ locale, params: { market } }))
    ),
    fallback: false,
  };
}
export function getStaticProps({ params }: { params: { market: Market } }) {
  return { props: getAlternatives(params.market) };
}

function Article({
  entry,
  meta,
  market,
  lower,
  priority,
  rate,
}: {
  entry: Alternative;
  meta: Meta;
  rate: Rate;
  market: Market;
  lower: boolean;
  priority: boolean;
}) {
  const { product: p, description } = entry;
  const { locale, money, unit } = useLocale();
  const offer = current(p, market);
  return (
    <article className="pair-product">
      <Link href={"/product/" + p.id + "?market=" + market} prefetch={false}>
        <a
          onClick={() =>
            track("open_comparison_item", {
              market,
              item_id: p.id,
              position: lower ? "lower" : "original",
            })
          }
        >
          <div className="photo">
            <Photo product={p} priority={priority} />
          </div>
          <div>
            <h3>{market === "cn" && locale === "zh-CN" ? p.cnName : p.name}</h3>
            <p lang={descriptionLanguage(market)}>
              {description}
              {offer.unit && " · " + unit(offer.unit)}
            </p>
            <PriceTag offer={offer} value={money(offer)} />
            <UnitRate rate={rate} market={market} />
          </div>
        </a>
      </Link>
      <Save product={p} offer={offer} meta={meta} />
    </article>
  );
}

type Props = ReturnType<typeof getAlternatives>;
export default function Browse(props: Props) {
  return <Pairs {...props} key={props.market} />;
}
function Pairs({ entries, pairs, market, meta }: Props) {
  const router = useRouter();
  useMarket(market);
  const { t, url, label, locale, productLabel, money } = useLocale();
  const [text, setText] = useState("");
  const [same, setSame] = useState(false);
  const [ratesOnly, setRatesOnly] = useState(false);
  const [cheapest, setCheapest] = useState(false);
  const path = "/alternatives/" + market;
  const title = t("compareHeading", t(market));
  const description = t("compareIntro", t(market), pairs.length);
  const search = normalize(text);
  function rate(id: string) {
    const entry = entries[id];
    return unitPrice(entry.description, current(entry.product, market));
  }
  const rows = pairs.map((pair) => ({
    ...pair,
    rates: compareUnitPrices(rate(pair.id), rate(pair.lower)),
  }));
  const results = rows.filter(({ id, lower, rates }) => {
    if (ratesOnly && !rates) return false;
    if (same && entries[id].product.name !== entries[lower].product.name)
      return false;
    return (
      !search ||
      [entries[id], entries[lower]].some(({ product: p, description }) =>
        normalize(
          [
            p.name,
            p.id,
            p.cnName,
            description,
            productLabel(p),
            label(p.category),
          ].join(" ")
        ).includes(search)
      )
    );
  });
  useSearchAnalytics(text, results.length, "alternatives", market);
  if (cheapest)
    results.sort(
      (a, b) =>
        current(entries[a.lower].product, market).price -
        current(entries[b.lower].product, market).price
    );
  const schema = {
    "@type": "CollectionPage",
    name: title,
    description,
    url: url(path),
    inLanguage: locale,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: pairs.map(({ id }, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: entries[id].product.name,
        url: url("/product/" + id),
      })),
    },
  };
  return (
    <div className="world">
      <Seo
        title={title + " · IKEA Low Price"}
        description={description}
        schema={schema}
        path={path}
      />
      <Header
        market={market}
        share={{ path, title }}
        query={text}
        search={setText}
      />
      <main className="world-wrap pairs-page">
        <div className="pair-toolbar">
          <nav aria-label={t("compareTools")}>
            <Link href={path}>
              <a aria-current="page">{t("compareLocal")}</a>
            </Link>
            <Link href={rankPath(market, "value")}>{t("value")}</Link>
          </nav>
          <MarketPicker
            market={market}
            onChange={(key) => router.push("/alternatives/" + key)}
          />
        </div>
        <header>
          <strong className="eyebrow">
            IKEA Low Price · {t("checked", marketDates(market, meta))}
          </strong>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        <div className="pair-filters">
          <label>
            <input
              type="checkbox"
              checked={same}
              onChange={(e) => setSame(e.target.checked)}
            />
            {t("sameLine")}
          </label>
          {rows.some((row) => row.rates) && (
            <label>
              <input
                type="checkbox"
                checked={ratesOnly}
                onChange={(e) => setRatesOnly(e.target.checked)}
              />
              {t("withUnit")}
            </label>
          )}
          <span role="status">{t("pairsCount", results.length)}</span>
          <label className="pair-sort">
            <Icon name="sort" size={17} />
            {t(cheapest ? "byLowest" : "byDifference")}
            <select
              value={cheapest ? "price" : "difference"}
              onChange={(e) => setCheapest(e.target.value === "price")}
              aria-label={t("sort")}
            >
              <option value="difference">{t("byDifference")}</option>
              <option value="price">{t("byLowest")}</option>
            </select>
          </label>
        </div>
        {results.map(({ id, lower, difference, rates }, i) => (
          <div className="pair" key={id}>
            <Article
              meta={meta}
              market={market}
              entry={entries[id]}
              rate={rates?.left}
              lower={false}
              priority={i < 2}
            />
            <div className="gap-info">
              <div className="pair-gap">
                <Icon name="compare" size={19} />
                {t("priceGap", money({ key: market, price: difference / 100 }))}
              </div>
              {rates && rates.right.price > rates.left.price && (
                <small className="rate-warning">{t("unitWarning")}</small>
              )}
            </div>
            <Article
              meta={meta}
              market={market}
              entry={entries[lower]}
              rate={rates?.right}
              lower
              priority={i < 2}
            />
          </div>
        ))}
        {!results.length && (
          <div className="world-empty">
            <h2>{t("noResults")}</h2>
            <button
              onClick={() => {
                setText("");
                setSame(false);
                setRatesOnly(false);
              }}
            >
              {t("clear")}
            </button>
          </div>
        )}
      </main>
      <Footer market={market} meta={meta} />
    </div>
  );
}
