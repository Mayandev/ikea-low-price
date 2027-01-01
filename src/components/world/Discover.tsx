import { useCatalog } from "./useCatalog";
import ShareButton from "./ShareButton";
import { localQuery, readLocal } from "@/localFilters";
import { Budget, collection, levels, readMax } from "@/budget";
import { fits, readSpace, Space, spaceQuery } from "@/fit";
import { FitForm, SpaceLimits } from "./SpaceFit";
import MarketPicker from "./MarketPicker";
import { ListSummary, ListRows } from "./ShoppingList";
import { ideaPath } from "@/ideas";
import BudgetPicker from "./BudgetPicker";
import PriceTag from "@/components/PriceTag";
import { useSearchAnalytics } from "./useSearchAnalytics";
import { event as track, itemEvent } from "@/utils/ga";
import { useState, useEffect, useContext, useMemo, useRef } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  current,
  defaultMarket,
  departmentKey,
  departments,
  inSection,
  Listing,
  marketDate,
  marketDates,
  isMarket,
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
import { Icon } from "./Icon";
import CategoryStrip, { categories } from "./CategoryStrip";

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
  space?: Space;
  q: string;
  category: string;
  order: typeof orders[number];
  limit: number;
  grouped: boolean;
};
function sameFilters(a: Filter, b: Filter) {
  return (
    a.q === b.q &&
    a.category === b.category &&
    a.order === b.order &&
    a.limit === b.limit &&
    a.grouped === b.grouped &&
    a.space?.w === b.space?.w &&
    a.space?.d === b.space?.d &&
    a.space?.h === b.space?.h
  );
}
const defaults: Filter = {
  space: undefined,
  q: "",
  category: "全部",
  order: orders[0],
  limit: perPage,
  grouped: true,
};
type Query = Record<string, string | string[] | undefined>;
function readFilters(params: Query, budget?: Budget): Filter {
  const { q, category, order, limit } = params;
  return {
    space: readSpace(params),
    grouped: params.group !== "items",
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
                    <PriceTag offer={o} value={money(o)} />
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
// The first page is already grouped and priced by getListing at build time.
function matchesInitial(filters: Filter, max: number, budget?: Budget) {
  const regular =
    budget && budget.department !== "all"
      ? departments[budget.department]
      : defaults.category;
  return (
    !filters.space &&
    !filters.q &&
    filters.order === defaults.order &&
    filters.grouped &&
    filters.category === regular &&
    filters.limit === perPage &&
    max === (budget?.max || 0)
  );
}

function needsFurniture({ q, space, order, category }: Filter, max: number) {
  return !!(
    q.trim() ||
    max ||
    space ||
    category !== defaults.category ||
    order === "recent" ||
    order === "drops" ||
    order === "tracked"
  );
}

export default function Discover({
  section,
  initial,
  variants,
  seriesCount,
  hasHistory: initialHasHistory,
  total,
  meta,
  budget,
}: Listing) {
  const router = useRouter();
  const { ids } = useContext(Favorites);
  const [fitOpen, setFitOpen] = useState(false);
  const fitButton = useRef<HTMLButtonElement>(null);
  const controlsStart = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState(() => readFilters({}, budget));
  const compare = section === "compare";
  const saved = section === "saved";
  const market = useMarket(isMarket(section) ? section : undefined);
  const regional = !compare && !saved;
  const scope = regional ? market : section;
  const recent = regional && filters.order === "recent";
  const drops = regional && filters.order === "drops";
  const max =
    budget?.max ||
    (regional ? readMax(readLocal(router.query).max, market) : 0);
  const base = section === "all" || section === "cn" ? "/" : "/" + section;
  const path = budget?.path || base;
  const { t, locale, url, amount, budgetName } = useLocale();
  useEffect(() => {
    if (!router.isReady) return;
    const restored = readFilters(readLocal(router.query), budget);
    setFilters((previous) =>
      sameFilters(previous, restored) ? previous : restored
    );
  }, [router.isReady, router.query, budget]);
  const { q, category, order, limit } = filters;
  const space = regional ? filters.space : undefined;
  function closeFit() {
    setFitOpen(false);
    fitButton.current?.focus({ preventScroll: true });
  }
  function showControls() {
    const start = controlsStart.current;
    if (start && start.getBoundingClientRect().top < 0)
      start.scrollIntoView({ block: "start" });
  }
  // Position the panel after insertion so scroll anchoring cannot hide it
  // behind the sticky category bar when opened halfway down the catalogue.
  useEffect(() => {
    if (fitOpen) showControls();
  }, [fitOpen]);
  function destination(next: Filter, ceiling: number) {
    const department = departmentKey(next.category);
    const page =
      regional && ceiling ? collection(market, ceiling, department) : undefined;
    const query = spaceQuery(regional ? next.space : undefined);
    if (!page && (base === "/" || saved)) query.market = market;
    if (ceiling && !page) query.max = String(ceiling);
    if (next.q) query.q = next.q;
    if (regional && !next.grouped) query.group = "items";
    if (department !== "all" && department !== page?.department)
      query.category = department;
    if (next.order !== defaults.order) query.order = next.order;
    if (next.limit !== perPage) query.limit = String(next.limit);
    return { pathname: page?.path || base, query: localQuery(query) };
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
    if (changes.category || changes.order || changes.grouped !== undefined) {
      showControls();
    }
    const target = destination(next, ceiling);
    if (target.pathname !== path || ceiling !== max) {
      router.push(target, undefined, { scroll: false });
      return;
    }
    setFilters(next);
    router.replace(target, undefined, { shallow: true, scroll: false });
  }
  // The unfiltered regional landing is the original Low Price collection.
  // Search, room dimensions, budgets and category browsing span both lists.
  const fullCatalog = !regional || needsFurniture(filters, max);
  const initialMarket = section === "all" ? defaultMarket(locale) : section;
  const matchesSeed =
    initialMarket === market && matchesInitial(filters, max, budget);
  const {
    items: index,
    warm,
    failed,
    retry,
  } = useCatalog(
    regional ? market : "all",
    meta.version,
    !matchesSeed || fitOpen
  );
  const showingSeed = matchesSeed && !index;
  const catalogue = useMemo(() => {
    const products =
      index ||
      (regional && initialMarket !== market
        ? []
        : variants
        ? initial.concat(variants)
        : initial);
    return products.filter(
      (p) =>
        inSection(p, scope, ids) && (fullCatalog || !current(p, scope).family)
    );
  }, [
    index,
    initial,
    variants,
    ids,
    scope,
    fullCatalog,
    regional,
    initialMarket,
    market,
  ]);
  // Preserve all non-price filters when looking for the nearest higher price.
  const candidates = useMemo(() => {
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
  const matched = useMemo(
    () => (space ? candidates.filter((p) => fits(p.size, space)) : candidates),
    [candidates, space]
  );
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
  useSearchAnalytics(
    q,
    index ? results.length : undefined,
    scope,
    compare ? "all" : market
  );
  const rowCount =
    showingSeed && seriesCount !== undefined
      ? seriesCount
      : groups
      ? groups.length
      : results.length;
  const shown = results.slice(0, limit);
  const hasHistory =
    regional &&
    (showingSeed
      ? initialHasHistory
      : catalogue.some((p) => current(p, scope).history));
  const noLocal =
    saved && index && !catalogue.some((p) => inSection(p, market));
  const emptyRanking =
    (drops || recent) &&
    index &&
    !max &&
    !space &&
    !q &&
    category === "全部" &&
    !results.length;
  const affordable =
    emptyRanking && collection(market, levels[market][0], "all");
  const extraFilters =
    space ||
    q ||
    (!budget && max > 0) ||
    (order !== defaults.order && !recent) ||
    departmentKey(category) !== (budget?.department || "all");
  const marketQuery = {
    ...spaceQuery(space),
    ...(q && { q }),
    ...(!grouped && { group: "items" }),
    ...(category !== "全部" && { category: departmentKey(category) }),
    ...(order !== orders[0] && order !== "tracked" && { order }),
  };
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
  const pageTitle = budget
    ? t("budgetTitle", title, country)
    : section === "all"
    ? t("homeTitle")
    : compare
    ? t("compareTitle")
    : isMarket(section) && locale === "en"
    ? title + " Products | Furniture and homeware"
    : title + t("suffix");
  const schema =
    section === "all"
      ? {
          "@type": "WebSite",
          name: "FurniRadar",
          alternateName: [t("brand"), "IKEA Low Price Products"],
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
    <div className={regional ? "world discovery" : "world"}>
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
        marketPicker={
          regional && (
            <MarketPicker
              compact
              market={market}
              onChange={(key) =>
                router.push({
                  pathname: key === "cn" ? "/" : "/" + key,
                  query: localQuery({
                    ...marketQuery,
                    ...(key === "cn" && { market: key }),
                  }),
                })
              }
            />
          )
        }
      />
      <main className="world-wrap">
        {regional ? (
          <section
            className="discovery-banner"
            data-collection={!!budget || isMarket(section)}
          >
            <div className="discovery-heading">
              <strong>
                <Icon name="star" size={18} />
                {locale === "en" && section === "all"
                  ? t("budgetNav")
                  : "IKEA Low Price"}
              </strong>{" "}
              <h1>
                {budget ? title.replace(/(\d) (元|€)/, "$1\u00a0$2") : title}
              </h1>{" "}
            </div>
            <Link href={"/room-studio?market=" + market} prefetch={false}>
              <a className="discovery-room">
                <picture>
                  <source
                    media="(max-width: 760px)"
                    srcSet="/thumb/discover-room.webp"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/discover-room.webp"
                    alt=""
                    width={1160}
                    height={496}
                    {...{ fetchpriority: "high" }}
                  />
                </picture>
                <span>
                  <Icon name="cube" size={18} />
                  {t("roomStudio")} <Icon name="right" size={14} />
                </span>
              </a>
            </Link>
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
              <time>
                {t(
                  "checked",
                  fullCatalog
                    ? marketDates(market, meta)
                    : marketDate(market, meta)
                )}
              </time>
            </p>
          </section>
        )}
        {regional && <div ref={controlsStart} />}
        {!emptyRanking && !noLocal && (
          <div className="controls">
            <CategoryStrip
              category={category}
              select={(value) => update({ category: value })}
            />
            {regional && (
              <button
                type="button"
                className="fit-trigger"
                ref={fitButton}
                aria-expanded={fitOpen}
                aria-controls={fitOpen ? "fit-form" : undefined}
                title={t("fitTitle")}
                data-active={!!space}
                onClick={() => {
                  if (!fitOpen)
                    track("open_fit", { market, placement: "catalog" });
                  setFitOpen(!fitOpen);
                }}
              >
                <Icon name="ruler" size={18} />
                <span>{t("fitTrigger")}</span>
              </button>
            )}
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
            <label className="sort" data-active={order !== defaults.order}>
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
        {regional && fitOpen && !emptyRanking && (
          <FitForm
            key={market + JSON.stringify(space)}
            market={market}
            initial={space}
            candidates={
              index
                ? candidates.filter(
                    (p) => !max || current(p, market).price <= max
                  )
                : undefined
            }
            onClose={closeFit}
            onApply={(value) => {
              closeFit();
              showControls();
              update({ space: value });
            }}
          />
        )}
        {!emptyRanking && extraFilters && (
          <div className="results-line" data-fit={!!space}>
            {space && (
              <SpaceLimits
                space={space}
                clear={() => update({ space: undefined })}
              />
            )}
            <span aria-live="polite">
              {q && `“${q}” · `}
              {order !== defaults.order && (
                <span className="mobile-order">{t(order)} · </span>
              )}
              {max > 0 && t("within", amount(market, max)) + " · "}
              {showingSeed && seriesCount !== undefined
                ? t("groupCount", seriesCount, total)
                : !index
                ? t("loading")
                : groups
                ? t("groupCount", groups.length, results.length)
                : t("results", results.length)}
              {compare &&
                (order === orders[1] || order === orders[2]) &&
                " · " + t("sorted")}
            </span>
            <button onClick={() => update({ ...defaults, grouped }, 0)}>
              {t("clear")} <Icon name="close" size={15} />
            </button>
          </div>
        )}
        {failed && (
          <div className="results-line">
            {t("failed")} <button onClick={retry}>{t("retry")}</button>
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
                ? groups.slice(0, limit).map((products, i) => {
                    const groupKey = [market, order, products[0].id].join("/");
                    return (
                      <SeriesTile
                        key={groupKey}
                        groupKey={groupKey}
                        space={space}
                        products={products}
                        meta={meta}
                        market={market}
                        added={
                          recent
                            ? current(products[0], market).added
                            : undefined
                        }
                        priority={i < 5}
                      />
                    );
                  })
                : shown.map((p, i) => (
                    <Tile
                      key={p.id}
                      product={p}
                      meta={meta}
                      section={scope}
                      space={space}
                      added={recent ? current(p, scope).added : undefined}
                      compact
                      priority={i < 5}
                    />
                  ))}
            </div>
          )
        ) : (
          <div className="world-empty">
            {index || showingSeed ? (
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
                ) : space && !matched.length ? (
                  <>
                    <h2>{t("fitNone")}</h2>
                    <p>
                      {t(
                        candidates.some((p) => p.size)
                          ? "fitMore"
                          : "fitUnknown"
                      )}
                    </p>
                    <button onClick={() => update({ space: undefined })}>
                      {t("fitClear")}
                    </button>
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
                    space={space}
                    market={market}
                    max={max}
                    meta={meta}
                    onRaise={(amount) => update({}, amount)}
                  />
                )}
                {regional &&
                  !space &&
                  market === "cn" &&
                  q &&
                  locale === "zh-CN" && (
                    <Link href={{ pathname: "/cn", query: localQuery({ q }) }}>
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
            onClick={() => {
              warm();
              update({ limit: limit + perPage });
            }}
          >
            {t("more")}{" "}
            <span>
              {limit} / {rowCount}
            </span>
            <Icon name="down" size={16} />
          </button>
        )}
      </main>
      {regional && (
        <div className="world-wrap share-catalog">
          <ShareButton kind="collection" path={path} title={pageTitle} />
        </div>
      )}
      <Footer meta={meta} market={compare ? undefined : market} />
    </div>
  );
}
