import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState, useMemo } from "react";
import {
  lists,
  rankPath,
  activePicks,
  List,
  rankPageSize as step,
  restorePicks,
} from "@/rankings";
import { getRankings } from "@/utils/worldData";
import { languages, useLocale } from "@/i18n";
import { Market, marketKeys, marketDates, current, normalize } from "@/world";
import { levels } from "@/budget";
import { Footer, Header, Seo } from "@/components/world/Shell";
import { useCatalog } from "@/components/world/useCatalog";
import { useMarket } from "@/components/world/useMarket";
import MarketPicker from "@/components/world/MarketPicker";
import RankCard, { PickRow } from "@/components/world/RankCard";
import { Icon } from "@/components/world/Icon";
import { useSearchAnalytics } from "@/components/world/useSearchAnalytics";
import { event as track } from "@/utils/ga";

type Params = { market: Market; kind: List };
export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      marketKeys.flatMap((market) =>
        lists.map((kind) => ({ locale, params: { market, kind } }))
      )
    ),
    fallback: false,
  };
}

export function getStaticProps({ params }: { params: Params }) {
  return { props: getRankings(params.market, params.kind) };
}

type Props = ReturnType<typeof getRankings>;

function useActivity(market: Market, version: string, enabled: boolean) {
  const [items, setItems] = useState<PickRow[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    let live = true;
    async function read(path: string) {
      const r = await fetch(path, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!r.ok) throw new Error();
      return r.json();
    }
    async function load() {
      const data = await read("/api/popular/" + market);
      if (!Array.isArray(data.items) || data.days !== 30) throw new Error();
      if (!data.items.length) return [];
      const products = await read("/browse/" + market + ".json?v=" + version);
      return activePicks(products, market, data.items).map((entry) => ({
        entry,
        activity: entry.activity,
      }));
    }
    setItems(undefined);
    setFailed(false);
    load()
      .then((rows) => {
        if (live) setItems(rows);
      })
      .catch(() => {
        if (live) setFailed(true);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      live = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [market, version, enabled, attempt]);
  return { items, failed, retry: () => retry((n) => n + 1) };
}

export default function Rankings(props: Props) {
  return <Board key={rankPath(props.market, props.kind)} {...props} />;
}

function Board(props: Props) {
  const { kind, market, meta } = props;
  const { t, url, locale, label, productLabel, amount } = useLocale();
  const router = useRouter();
  useMarket(market);
  const path = rankPath(market, kind);
  const popular = kind === "popular";
  const [second, setSecond] = useState(
    !popular && props.rows.every((r) => r.basis === "pack")
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [max, setMax] = useState(0);
  const [limit, setLimit] = useState(step);
  const site = popular && second;
  const { items, failed, retry } = useActivity(market, meta.version, site);
  const title = t("rankingTitle", t(market), t(kind));
  const officialRule = market === "cn" ? "rankCategoryRule" : "rankReviewsRule";
  const intro = popular
    ? t(site ? "rankSiteRule" : officialRule)
    : t(second ? "packIntro" : "valueIntro");
  const description = title + " · " + t(popular ? officialRule : "valueIntro");
  const hasOfficial = props.rows.length > 0;
  const filtering = !!(category || max || normalize(query));
  const allPicks =
    props.kind === "popular" &&
    props.order.length > step &&
    !site &&
    (limit > step || filtering);
  const catalog = useCatalog(market, meta.version, allPicks);
  const warm =
    props.kind === "popular" && !site && props.order.length > step
      ? catalog.warm
      : undefined;
  const waiting = allPicks && !catalog.items;
  const order = props.kind === "popular" ? props.order : undefined;
  const expanded = useMemo(
    () =>
      order && catalog.items
        ? restorePicks(catalog.items, market, order)
        : undefined,
    [order, catalog.items, market]
  );
  const initial: PickRow[] =
    props.kind === "value"
      ? props.rows.map((value) => ({ entry: value.entry, value }))
      : props.rows.length
      ? (expanded || props.rows).map((entry) => ({
          entry,
          signal: entry.signal,
        }))
      : props.fallback.map((entry) => ({ entry }));
  const rows = site
    ? items || []
    : popular
    ? initial
    : initial.filter((r) => (r.value?.basis === "pack") === second);
  const categories =
    props.kind === "popular" && hasOfficial && !site
      ? props.categories
      : Array.from(new Set(rows.map((r) => r.entry.product.category)));
  const term = normalize(query);
  const results = rows.filter(
    ({ entry: { product: p, description }, value, signal }) =>
      (!category || category === p.category) &&
      (!max || current(p, market).price <= max) &&
      (!term ||
        normalize(
          [
            p.name,
            p.id,
            p.cnName,
            description,
            label(p.category),
            signal && "category" in signal ? signal.category : "",
            productLabel(p),
            value?.other.product.name,
            value?.other.product.cnName,
            value?.other.product.id,
          ].join(" ")
        ).includes(term))
  );
  const count =
    props.kind === "popular" && hasOfficial && !site && !expanded && !filtering
      ? props.order.length
      : results.length;
  useSearchAnalytics(
    query,
    (site && !items) || waiting ? undefined : results.length,
    "rankings",
    market
  );
  function clear() {
    setQuery("");
    setMax(0);
    setCategory("");
    setLimit(step);
  }
  function selectTab(next: boolean) {
    if (next === second) return;
    clear();
    setSecond(next);
    track("select_ranking", {
      market,
      ranking: popular
        ? next
          ? "activity"
          : "official"
        : next
        ? "pack"
        : "unit",
    });
  }
  const officialLabel = market === "cn" ? "rankOfficial" : "rankReviews";
  const options = popular
    ? [t(officialLabel), t("rankSite")]
    : [t("unitBasis"), t("packPrice")];
  const primary = initial.filter(
    (row) => popular || row.value?.basis !== "pack"
  );
  const schema = {
    "@type": "CollectionPage",
    name: title,
    url: url(path),
    description,
    inLanguage: locale,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: (primary.length ? primary : initial)
        .slice(0, step)
        .map(({ entry: { product: p } }, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.name,
          url: url("/product/" + p.id),
        })),
    },
  };
  return (
    <div className="world">
      <Seo
        path={path}
        title={title + " | IKEA Low Price"}
        description={description}
        schema={schema}
      />
      <Header
        share={{ path, title }}
        market={market}
        query={query}
        search={(v) => {
          setQuery(v);
          setLimit(step);
        }}
      />
      <main className="world-wrap rank-page">
        <section className={"rank-hero rank-" + kind}>
          <div>
            <p className="catalog-caption">
              {t("rankChecked", marketDates(market, meta))}
            </p>
            <h1>{t(kind)}</h1>
            <div className="rank-links">
              <MarketPicker
                market={market}
                onChange={(m) => router.push(rankPath(m, kind))}
              />
              <Link
                href={
                  popular
                    ? rankPath(market, "value")
                    : "/alternatives/" + market
                }
                prefetch={false}
              >
                <a>
                  {t(popular ? "value" : "compareLocal")}
                  <Icon name="right" size={16} />
                </a>
              </Link>
            </div>
          </div>
        </section>
        <div className="rank-tools">
          <div className="rank-switch" role="group" aria-label={t(kind)}>
            {options.map((option, i) => (
              <button
                type="button"
                key={option}
                aria-pressed={second === !!i}
                onClick={() => selectTab(!!i)}
              >
                <Icon
                  name={
                    popular ? (i ? "trend" : "award") : i ? "storage" : "ruler"
                  }
                  size={17}
                />
                {option}
              </button>
            ))}
          </div>
          {rows.length > 0 && (
            <div className="rank-filters">
              <label>
                {category ? label(category) : t("rankChoose")}
                <Icon name="down" size={14} />
                <select
                  onFocus={warm}
                  aria-label={t("rankChoose")}
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setLimit(step);
                  }}
                >
                  <option value="">{label("全部")}</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {label(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {max ? t("within", amount(market, max)) : t("maxPrice")}
                <Icon name="down" size={14} />
                <select
                  onFocus={warm}
                  aria-label={t("maxPrice")}
                  value={max}
                  onChange={(e) => {
                    setMax(Number(e.target.value));
                    setLimit(step);
                  }}
                >
                  <option value={0}>{t("unlimited")}</option>
                  {levels[market].map((n) => (
                    <option key={n} value={n}>
                      {t("within", amount(market, n))}
                    </option>
                  ))}
                </select>
              </label>
              <span role="status">
                {waiting ? (
                  catalog.failed ? (
                    <>
                      {t("failed")}{" "}
                      <button onClick={catalog.retry} type="button">
                        {t("retry")}
                      </button>
                    </>
                  ) : (
                    t("loading")
                  )
                ) : (
                  t("rankCount", count)
                )}
              </span>
            </div>
          )}
        </div>
        <div className="rank-rule">
          <p>{popular && !hasOfficial && !site ? t("rankFallback") : intro}</p>
          {!popular && (
            <details>
              <summary>{t("rankMethod")}</summary>
              <p>{t("rankValueRule")}</p>
            </details>
          )}
        </div>
        {waiting && filtering ? null : site && !items?.length ? (
          <div className="world-empty" role="status">
            <h2>
              {failed
                ? t("rankUnavailable")
                : items
                ? t("rankWaiting")
                : t("loading")}
            </h2>
            {failed && <button onClick={retry}>{t("retry")}</button>}
            <button onClick={() => selectTab(false)}>
              {t(officialLabel)} →
            </button>
          </div>
        ) : results.length ? (
          <div
            className={"rank-grid " + (popular ? "popular-grid" : "value-grid")}
          >
            {results.slice(0, limit).map((row, i) => (
              <RankCard
                key={row.entry.product.id}
                row={row}
                market={market}
                meta={meta}
                position={i + 1}
              />
            ))}
          </div>
        ) : (
          <div className="world-empty">
            <h2>{t("noResults")}</h2>
            {rows.length ? (
              <button onClick={clear}>{t("clear")}</button>
            ) : (
              <button onClick={() => selectTab(!second)}>
                {options[second ? 0 : 1]} →
              </button>
            )}
          </div>
        )}
        {waiting && !filtering ? (
          <button
            className="load-more"
            disabled={!catalog.failed}
            onClick={catalog.retry}
          >
            {catalog.failed ? t("retry") : t("loading")}
          </button>
        ) : (
          !waiting &&
          count > limit && (
            <button
              className="load-more"
              onClick={() => setLimit(limit + step)}
            >
              {t("more")}{" "}
              <span>
                {limit} / {count}
              </span>
              <Icon name="down" size={16} />
            </button>
          )
        )}
      </main>
      <Footer market={market} meta={meta} />
    </div>
  );
}
