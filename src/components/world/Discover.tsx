import { Budget, collection, levels, readMax } from "@/budget";
import MarketPicker from "./MarketPicker";
import { ListSummary, ListRows } from "./ShoppingList";
import { ideaPath } from "@/ideas";
import BudgetPicker from "./BudgetPicker";
import PriceTag from "@/components/PriceTag";
import { useSearchAnalytics } from "./useSearchAnalytics";
import { event as track, itemEvent } from "@/utils/ga";
import { useState, useEffect, useContext, useMemo } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  current,
  departmentKey,
  departments,
  inSection,
  Listing,
  markets,
  marketDate,
  isMarket,
  defaultMarket,
  perPage,
  Product,
  Meta,
} from "@/world";
import { useMarket } from "./useMarket";
import { productMatcher } from "@/catalogSearch";
import { groupSeries } from "@/series";
import SeriesTile from "./SeriesTile";
import NearBudget from "./NearBudget";
import { useLocale } from "@/i18n";
import {
  Favorites,
  Flag,
  Header,
  Footer,
  Tile,
  Seo,
  Photo,
  Save,
} from "./Shell";
import { Icon, IconName } from "./Icon";

const categories: [string, IconName][] = [
  ["全部", "all"],
  ["家具", "furniture"],
  ["收纳", "storage"],
  ["餐厨", "kitchen"],
  ["灯具", "lamp"],
  ["纺织", "textile"],
  ["装饰", "decor"],
  ["其他", "other"],
];
const orders = [
  "featured",
  "low",
  "high",
  "most",
  "tracked",
  "drops",
  "recent",
] as const;
const legacyOrders = [
  "精选推荐",
  "价格从低到高",
  "价格从高到低",
  "比价市场最多",
];

type Filter = {
  q: string;
  category: string;
  order: typeof orders[number];
  limit: number;
  grouped: boolean;
};
const defaults: Filter = {
  q: "",
  category: "全部",
  order: orders[0],
  limit: perPage,
  grouped: false,
};
type Query = Record<string, string | string[] | undefined>;
function readFilters(params: Query, budget?: Budget): Filter {
  const { q, category, order, limit } = params;
  return {
    grouped: params.group === "series",
    q: typeof q === "string" ? q : "",
    category:
      budget && budget.department !== "all"
        ? departments[budget.department]
        : categories.find(
            ([c]) => category === c || category === departmentKey(c)
          )?.[0] || defaults.category,
    order:
      orders.find(
        (o, i) =>
          o === order ||
          (typeof order === "string" && legacyOrders[i] === order)
      ) || defaults.order,
    limit: Math.max(perPage, parseInt(String(limit), 10) || perPage),
  };
}
function ComparisonRows({
  products,
  meta,
}: {
  products: Product[];
  meta: Meta;
}) {
  const market = useMarket();
  const { t, money, unit, terms, productLabel, reference } = useLocale();
  return (
    <div className="comparison">
      {products.map((p) => (
        <article key={p.id}>
          <Link href={"/product/" + p.id} prefetch={false}>
            <a
              onClick={() => {
                const o = current(p, market);
                itemEvent("select_item", p, o, {
                  item_list_id: "compare",
                });
              }}
            >
              <div className="compare-name">
                <div className="photo">
                  <Photo product={p} />
                </div>
                <div>
                  <h3>{p.name}</h3>
                  <span>
                    {productLabel(p)} · {p.id}
                  </span>
                </div>
              </div>
              <div className="offers">
                {p.offers.map((o) => (
                  <div key={o.key}>
                    <span>
                      <Flag code={o.key} />
                      {t(o.key)}
                    </span>
                    {terms(o) && <small>{terms(o)}</small>}
                    <PriceTag value={money(o)} />
                    {o.unit && <small className="unit">/ {unit(o.unit)}</small>}
                    <small>{reference(o, meta)}</small>
                  </div>
                ))}
              </div>
              <Icon name="right" />
            </a>
          </Link>
          <Save product={p} offer={current(p, market)} meta={meta} />
        </article>
      ))}
    </div>
  );
}
let cached: { version: string; items: Product[] } | undefined;
export default function Discover({
  section,
  initial,
  total,
  meta,
  budget,
}: Listing) {
  const router = useRouter();
  const { ids } = useContext(Favorites);
  const [index, setIndex] = useState<Product[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filters, setFilters] = useState(() => readFilters({}, budget));
  const compare = section === "compare";
  const saved = section === "saved";
  const market = useMarket(isMarket(section) ? section : undefined);
  const regional = !compare && !saved;
  const scope = regional ? market : section;
  const recent = regional && filters.order === "recent";
  const drops = regional && filters.order === "drops";
  const max = budget?.max || (regional ? readMax(router.query.max, market) : 0);
  const base = section === "all" || section === "cn" ? "/" : "/" + section;
  const path = budget?.path || base;
  const { t, locale, url, label, amount, budgetName } = useLocale();
  const country = t(market);
  const hero = isMarket(section) ? t("marketHero", country) : t("hero");
  const highlight = isMarket(section)
    ? t("marketHighlight", country)
    : t("highlight");
  const title = budget
    ? budgetName(budget)
    : compare
    ? t("compare")
    : saved
    ? t("saved")
    : hero + highlight;
  const description = budget
    ? t("budgetDescription", title, country, total)
    : compare
    ? t("compareDescription", total)
    : saved
    ? t("savedDescription")
    : isMarket(section)
    ? t("marketDescription", country, total)
    : t("homeDescription");
  useEffect(() => {
    if (!router.isReady) return;
    setFilters(readFilters(router.query, budget));
  }, [router.isReady, router.query, budget]);
  useEffect(() => {
    if (cached?.version === meta.version) {
      setIndex(cached.items);
      return;
    }
    const controller = new AbortController();
    setFailed(false);
    fetch("/market-index.json?v=" + meta.version, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((items) => {
        if (!Array.isArray(items) || !items.length) throw Error();
        cached = { items, version: meta.version };
        setIndex(items);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt, meta.version]);
  const { q, category, order, limit } = filters;
  function destination(next: Filter, ceiling: number) {
    const department = departmentKey(next.category);
    const page =
      regional && ceiling ? collection(market, ceiling, department) : undefined;
    const query: Record<string, string> = {};
    if (!page && (base === "/" || saved)) query.market = market;
    if (ceiling && !page) query.max = String(ceiling);
    if (next.q) query.q = next.q;
    if (regional && next.grouped) query.group = "series";
    if (department !== "all" && department !== page?.department)
      query.category = department;
    if (next.order !== defaults.order) query.order = next.order;
    if (next.limit !== perPage) query.limit = String(next.limit);
    return { pathname: page?.path || base, query };
  }
  function update(changes: Partial<Filter>, ceiling = max) {
    const next = { ...filters, limit: perPage, ...changes };
    if (next.category !== filters.category)
      track("select_category", {
        market: compare ? "all" : market,
        category: departmentKey(next.category),
      });
    if (next.order !== filters.order)
      track("select_sort", {
        market: compare ? "all" : market,
        sort_order: next.order,
      });
    const target = destination(next, ceiling);
    if (target.pathname !== path || ceiling !== max) {
      router.push(target, undefined, { scroll: false });
      return;
    }
    setFilters(next);
    router.replace(target, undefined, { shallow: true, scroll: false });
  }
  const catalogue = useMemo(
    () => (index || initial).filter((p) => inSection(p, scope, ids)),
    [index, initial, ids, scope]
  );
  // Preserve all non-price filters when looking for the nearest higher price.
  const matched = useMemo(() => {
    const matches = productMatcher(q, compare ? undefined : market);
    return catalogue.filter(
      (p) =>
        (!saved || inSection(p, market)) &&
        (!recent || current(p, scope).added) &&
        (!drops || current(p, scope).drop) &&
        (!regional || order !== "tracked" || current(p, scope).history) &&
        (category === "全部" || p.category === category) &&
        matches(p)
    );
  }, [
    catalogue,
    q,
    compare,
    market,
    saved,
    recent,
    scope,
    drops,
    regional,
    order,
    category,
  ]);
  const results = useMemo(() => {
    const list = matched.filter((p) => !max || current(p, scope).price <= max);
    if (order === orders[1] || order === orders[2]) {
      const price = (p: Product) =>
        compare ? p.offers[0].cny : current(p, market).price;
      list.sort(
        (a, b) => (price(a) - price(b)) * (order === orders[1] ? 1 : -1)
      );
    } else if (recent) {
      list.sort((a, b) =>
        current(b, scope).added!.localeCompare(current(a, scope).added!)
      );
    } else if (drops) {
      const ratio = (p: Product) => {
        const offer = current(p, scope);
        return offer.price / offer.drop!.previous;
      };
      list.sort((a, b) => ratio(a) - ratio(b));
    } else if (order === orders[3])
      list.sort((a, b) => b.offers.length - a.offers.length);
    else if (saved) list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    return list;
  }, [matched, max, scope, order, compare, market, recent, drops, saved, ids]);
  const grouped = regional && filters.grouped;
  const groups = useMemo(
    () => (grouped ? groupSeries(results, market) : undefined),
    [grouped, results, market]
  );
  const rowCount = groups ? groups.length : results.length;
  useSearchAnalytics(
    q,
    index ? results.length : undefined,
    scope,
    compare ? "all" : market
  );
  const shown = results.slice(0, limit);
  const count = index
    ? max || recent
      ? results.length
      : catalogue.length
    : section === "all" && market !== defaultMarket(locale)
    ? undefined
    : total;
  const hasHistory =
    regional && catalogue.some((p) => current(p, scope).history);
  const noLocal =
    saved && index && !catalogue.some((p) => inSection(p, market));
  const emptyRanking =
    (drops || recent) &&
    index &&
    !max &&
    !q &&
    category === "全部" &&
    !results.length;
  const affordable =
    emptyRanking && collection(market, levels[market][0], "all");
  const extraFilters =
    q ||
    (!budget && max > 0) ||
    (order !== defaults.order && !recent) ||
    departmentKey(category) !== (budget?.department || "all");
  const marketQuery = {
    ...(q && { q }),
    ...(grouped && { group: "series" }),
    ...(category !== "全部" && { category: departmentKey(category) }),
    ...(order !== orders[0] && order !== "tracked" && { order }),
  };
  const pageTitle = budget
    ? t("budgetTitle", title, country)
    : section === "all"
    ? t("homeTitle")
    : compare
    ? t("compareTitle")
    : title + t("suffix");
  const schema =
    section === "all"
      ? {
          "@type": "WebSite",
          name: t("brand"),
          ...(locale === "zh-CN" || locale === "en"
            ? { alternateName: "IKEA Low Price Products" }
            : {}),
          url: url("/"),
          inLanguage: locale,
        }
      : {
          "@type": "CollectionPage",
          name: title,
          url: url(path),
          inLanguage: locale,
          description,
          ...(budget && {
            mainEntity: {
              "@type": "ItemList",
              itemListElement: initial.map((p, i) => ({
                "@type": "ListItem",
                position: i + 1,
                url: url("/product/" + p.id),
                name: p.name,
              })),
            },
          }),
        };
  return (
    <div className="world">
      <Seo
        title={pageTitle}
        path={path}
        description={description}
        schema={schema}
      />
      <Header
        market={compare ? undefined : market}
        query={q}
        search={(value) => update({ q: value })}
      />
      <main className="world-wrap">
        {!saved && !compare ? (
          <section
            className={"world-hero" + (budget ? " collection-hero" : "")}
          >
            <div className="hero-text">
              {locale !== "en" || isMarket(section) ? (
                <strong className="eyebrow">IKEA Low Price</strong>
              ) : null}
              {budget ? (
                <h1>{title}</h1>
              ) : (
                <h1>
                  {hero}
                  <span>{highlight}</span>
                </h1>
              )}
              <div className="market-info">
                <MarketPicker
                  market={market}
                  onChange={(key) =>
                    router.push({
                      pathname: key === "cn" ? "/" : "/" + key,
                      query: {
                        ...marketQuery,
                        ...(key === "cn" && { market: key }),
                      },
                    })
                  }
                />
                <span>
                  {count === undefined ? t("loading") : t("localCount", count)}{" "}
                  · {markets[market].currency}
                </span>
              </div>
            </div>
            {((!drops && !recent) || max > 0) && (
              <BudgetPicker
                key={market}
                market={market}
                max={max}
                href={(value) =>
                  destination({ ...filters, limit: perPage }, value)
                }
                apply={(value) => update({}, value)}
              />
            )}
          </section>
        ) : (
          <section className="world-intro">
            {compare && (
              <div className="pair-toolbar">
                <nav aria-label={t("compareTools")}>
                  <Link href={"/alternatives/" + market}>
                    <a>{t("compareLocal")}</a>
                  </Link>
                  <Link href="/compare">
                    <a aria-current="page">{t("compare")}</a>
                  </Link>
                </nav>
              </div>
            )}
            <h1>{title}</h1>
            <p>{description}</p>
          </section>
        )}
        {saved && !!ids.length && index && (
          <ListSummary
            market={market}
            products={catalogue}
            meta={meta}
            select={(key) =>
              router.push(
                { pathname: "/saved", query: { market: key } },
                undefined,
                { scroll: false }
              )
            }
          />
        )}
        {(drops || recent) && (
          <section className="drop-info">
            <h2>{t(recent ? "recentTitle" : "dropTitle")}</h2>
            <p>
              {t(recent ? "recentRule" : "dropRule")}{" "}
              <time>{t("checked", marketDate(market, meta))}</time>
            </p>
          </section>
        )}
        {!emptyRanking && !noLocal && (
          <div className="controls">
            <nav className="cats" aria-label={t("directory")}>
              {categories.map(([c, icon]) => (
                <button
                  type="button"
                  key={c}
                  aria-pressed={category === c}
                  onClick={() => update({ category: c })}
                >
                  <Icon name={icon} size={19} />
                  {label(c)}
                </button>
              ))}
            </nav>
            {regional && (
              <button
                type="button"
                className="series-toggle"
                aria-label={t("groupSeries")}
                title={t("groupSeries")}
                aria-pressed={grouped}
                onClick={() => {
                  track("group_series", { market, enabled: !grouped });
                  update({ grouped: !grouped });
                }}
              >
                <Icon name="layers" size={18} />
                <span>{t("groupSeries")}</span>
              </button>
            )}
            <label className="sort">
              <Icon name="sort" size={18} />
              <span>{t(order)}</span>
              <Icon name="down" size={14} />
              <select
                aria-label={t("sort")}
                value={order}
                onChange={(e) =>
                  update({ order: e.target.value as Filter["order"] })
                }
              >
                {orders
                  .filter((o) => o !== "most" || compare || order === "most")
                  .filter((o) =>
                    o === "tracked"
                      ? hasHistory || order === o
                      : (o !== "drops" && o !== "recent") || regional
                  )
                  .map((o) => (
                    <option key={o} value={o}>
                      {t(o)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        )}
        {!emptyRanking && (extraFilters || grouped) && (
          <div className="results-line">
            <span aria-live="polite">
              {q && `“${q}” · `}
              {max > 0 && t("within", amount(market, max)) + " · "}
              {!index
                ? t("loading")
                : groups
                ? t("groupCount", groups.length, results.length)
                : t("results", results.length)}
              {compare &&
                (order === orders[1] || order === orders[2]) &&
                " · " + t("sorted")}
            </span>
            {extraFilters && (
              <button onClick={() => update({ ...defaults, grouped }, 0)}>
                {t("clear")} <Icon name="close" size={15} />
              </button>
            )}
          </div>
        )}
        {failed && (
          <div className="results-line">
            {t("failed")}{" "}
            <button onClick={() => setAttempt((a) => a + 1)}>
              {t("retry")}
            </button>
          </div>
        )}
        {shown.length > 0 ? (
          compare ? (
            <ComparisonRows products={shown} meta={meta} />
          ) : saved ? (
            <ListRows products={shown} market={market} />
          ) : (
            <div className="product-grid">
              {groups
                ? groups
                    .slice(0, limit)
                    .map((products, i) => (
                      <SeriesTile
                        key={market + "/" + products[0].id}
                        products={products}
                        meta={meta}
                        market={market}
                        added={
                          recent
                            ? current(products[0], market).added
                            : undefined
                        }
                        priority={i < 4}
                      />
                    ))
                : shown.map((p, i) => (
                    <Tile
                      key={p.id}
                      product={p}
                      meta={meta}
                      section={scope}
                      added={recent ? current(p, scope).added : undefined}
                      priority={i < 4}
                    />
                  ))}
            </div>
          )
        ) : (
          <div className="world-empty">
            {index ? (
              <>
                {emptyRanking ? (
                  <>
                    <h2>{t(recent ? "noRecent" : "noDrops")}</h2>
                    {recent ? (
                      meta.started[market] === marketDate(market, meta) && (
                        <p>{t("baseline")}</p>
                      )
                    ) : (
                      <p>{t("tracking")}</p>
                    )}
                    {!recent && (
                      <Link href={"/alternatives/" + market}>
                        {t("compareLocal") + " →"}
                      </Link>
                    )}
                    {recent && (
                      <Link href={ideaPath(market)}>
                        <a>{t("ideas")} →</a>
                      </Link>
                    )}
                    {affordable && (
                      <Link href={affordable.path} prefetch={false}>
                        <a>{budgetName(affordable)} →</a>
                      </Link>
                    )}
                    {!recent && hasHistory && (
                      <button onClick={() => update({ order: "tracked" })}>
                        {t("tracked")} →
                      </button>
                    )}
                  </>
                ) : (
                  <h2>
                    {saved && !ids.length
                      ? t("empty")
                      : noLocal
                      ? t("noPrice")
                      : t("noResults")}
                  </h2>
                )}
                {regional && max > 0 && (
                  <NearBudget
                    products={matched}
                    market={market}
                    max={max}
                    meta={meta}
                    onRaise={(amount) => update({}, amount)}
                  />
                )}
                {regional && market === "cn" && q && locale === "zh-CN" && (
                  <Link href={{ pathname: "/cn", query: { q } }}>
                    在中国指南中查旧货号 →
                  </Link>
                )}
                {max > 0 && (
                  <button onClick={() => update({}, 0)}>
                    {t("clearBudget")}
                  </button>
                )}
                {noLocal ? (
                  <Link href="/">
                    <a>{t("discover")} →</a>
                  </Link>
                ) : (
                  <button onClick={() => update(defaults, 0)}>
                    {t("viewAll")}
                  </button>
                )}
              </>
            ) : (
              !failed && t("loading")
            )}
          </div>
        )}
        {rowCount > limit && (
          <button
            className="load-more"
            onClick={() => update({ limit: limit + perPage })}
          >
            {t("more")}{" "}
            <span>
              {limit} / {rowCount}
            </span>
            <Icon name="down" size={16} />
          </button>
        )}
      </main>
      <Footer meta={meta} market={compare ? undefined : market} />
    </div>
  );
}
