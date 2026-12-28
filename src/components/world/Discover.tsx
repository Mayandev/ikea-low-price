import { Budget, collection, levels, readMax } from "@/budget";
import BudgetPicker from "./BudgetPicker";
import PriceTag from "@/components/PriceTag";
import { event as track } from "@/utils/ga";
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
  marketKeys,
  normalize,
  perPage,
  Product,
  Meta,
} from "@/world";
import { useMarket } from "./useMarket";
import { labels } from "@/labels";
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
const orders = ["featured", "low", "high", "most", "tracked", "drops"] as const;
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
};
const defaults: Filter = {
  q: "",
  category: "全部",
  order: orders[0],
  limit: perPage,
};
type Query = Record<string, string | string[] | undefined>;
function readFilters(params: Query, budget?: Budget): Filter {
  const { q, category, order, limit } = params;
  return {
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
  const { t, money, unit, terms, productLabel, reference } = useLocale();
  return (
    <div className="comparison">
      {products.map((p) => (
        <article key={p.id}>
          <Link href={"/product/" + p.id} prefetch={false}>
            <a>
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
          <Save product={p} />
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
    if (!page && base === "/") query.market = market;
    if (ceiling && !page) query.max = String(ceiling);
    if (next.q) query.q = next.q;
    if (department !== "all" && department !== page?.department)
      query.category = department;
    if (next.order !== defaults.order) query.order = next.order;
    if (next.limit !== perPage) query.limit = String(next.limit);
    return { pathname: page?.path || base, query };
  }
  function update(changes: Partial<Filter>, ceiling = max) {
    const next = { ...filters, limit: perPage, ...changes };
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
  const results = useMemo(() => {
    const query = normalize(q);
    const list = catalogue.filter(
      (p) =>
        (!max || current(p, scope).price <= max) &&
        (!drops || current(p, scope).drop) &&
        (!regional || order !== "tracked" || current(p, scope).history) &&
        (category === "全部" || p.category === category) &&
        (!query ||
          normalize(
            [
              p.id,
              p.name,
              p.cnName,
              p.cnDescription,
              p.label,
              p.category,
              p.type,
              p.deType,
              ...(labels[p.label] || []),
              ...(labels[p.category] || []),
            ].join(" ")
          ).includes(query))
    );
    if (order === orders[1] || order === orders[2]) {
      const price = (p: Product) =>
        regional ? current(p, scope).price : p.offers[0].cny;
      list.sort(
        (a, b) => (price(a) - price(b)) * (order === orders[1] ? 1 : -1)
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
  }, [catalogue, scope, ids, category, order, regional, saved, q, drops, max]);
  // Report the settled result count, never the visitor's raw search text.
  useEffect(() => {
    if (!q.trim() || !index) return;
    const timer = window.setTimeout(
      () =>
        track("catalog_search", {
          result_count: results.length,
          section: scope,
        }),
      750
    );
    return () => window.clearTimeout(timer);
  }, [q, index, results.length, scope]);
  const shown = results.slice(0, limit);
  const count = index
    ? max
      ? results.length
      : catalogue.length
    : section === "all" && market !== defaultMarket(locale)
    ? undefined
    : total;
  const hasHistory =
    regional && catalogue.some((p) => current(p, scope).history);
  const emptyRanking =
    drops && index && !max && !q && category === "全部" && !results.length;
  const affordable =
    emptyRanking && collection(market, levels[market][0], "all");
  const extraFilters =
    q ||
    (!budget && max > 0) ||
    order !== defaults.order ||
    departmentKey(category) !== (budget?.department || "all");
  const marketQuery = {
    ...(q && { q }),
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
        market={regional ? market : undefined}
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
                <label className="market-picker">
                  <Flag code={market} />
                  {country}
                  <Icon name="down" size={15} />
                  <select
                    aria-label={t("market")}
                    value={market}
                    onChange={(event) => {
                      const key = event.target.value;
                      track("select_market", { market: key });
                      router.push({
                        pathname: key === "cn" ? "/" : "/" + key,
                        query: {
                          ...marketQuery,
                          ...(key === "cn" && { market: key }),
                        },
                      });
                    }}
                  >
                    {marketKeys.map((key) => (
                      <option value={key} key={key}>
                        {t(key)} · {markets[key].currency}
                      </option>
                    ))}
                  </select>
                </label>
                <span>
                  {count === undefined ? t("loading") : t("localCount", count)}{" "}
                  · {markets[market].currency}
                </span>
              </div>
            </div>
            {!drops && (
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
            <h1>{title}</h1>
            <p>{description}</p>
          </section>
        )}
        {drops && (
          <section className="drop-info">
            <h2>{t("dropTitle")}</h2>
            <p>
              {t("dropRule")}{" "}
              <time>{t("checked", marketDate(market, meta))}</time>
            </p>
          </section>
        )}
        {!emptyRanking && (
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
                  .filter((o) =>
                    o === "tracked"
                      ? hasHistory || order === o
                      : o !== "drops" || regional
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
        {!emptyRanking && extraFilters && (
          <div className="results-line">
            <span aria-live="polite">
              {q && `“${q}” · `}
              {max > 0 && t("within", amount(market, max)) + " · "}
              {index ? t("results", results.length) : t("loading")}
              {!regional &&
                (order === orders[1] || order === orders[2]) &&
                " · " + t("sorted")}
            </span>
            <button onClick={() => update(defaults, 0)}>
              {t("clear")} <Icon name="close" size={15} />
            </button>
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
          ) : (
            <div className="product-grid">
              {shown.map((p, i) => (
                <Tile
                  key={p.id}
                  product={p}
                  meta={meta}
                  section={scope}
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
                    <h2>{t("noDrops")}</h2>
                    <p>{t("tracking")}</p>
                    {affordable && (
                      <Link href={affordable.path} prefetch={false}>
                        <a>{budgetName(affordable)} →</a>
                      </Link>
                    )}
                    {hasHistory && (
                      <button onClick={() => update({ order: "tracked" })}>
                        {t("tracked")} →
                      </button>
                    )}
                  </>
                ) : (
                  <h2>{saved && !ids.length ? t("empty") : t("noResults")}</h2>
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
                {saved && !ids.length ? (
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
        {results.length > limit && (
          <button
            className="load-more"
            onClick={() => update({ limit: limit + perPage })}
          >
            {t("more")}{" "}
            <span>
              {shown.length} / {results.length}
            </span>
            <Icon name="down" size={16} />
          </button>
        )}
      </main>
      <Footer meta={meta} market={regional ? market : undefined} />
    </div>
  );
}
