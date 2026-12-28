import PriceTag from "@/components/PriceTag";
import { event as track } from "@/utils/ga";
import { useState, useEffect, useContext, useMemo } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  current,
  departmentKey,
  inSection,
  Listing,
  Market,
  marketKeys,
  normalize,
  perPage,
  Product,
  Meta,
} from "@/world";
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
const orders = ["featured", "low", "high", "most"] as const;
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
function readFilters(params: Query): Filter {
  const { q, category, order, limit } = params;
  return {
    q: typeof q === "string" ? q : "",
    category:
      categories.find(
        ([c]) => category === c || category === departmentKey(c)
      )?.[0] || defaults.category,
    order:
      orders.find((o, i) => o === order || legacyOrders[i] === order) ||
      defaults.order,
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
  const { t, money, unit, productLabel, reference } = useLocale();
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
export default function Discover({ section, initial, total, meta }: Listing) {
  const router = useRouter();
  const { ids } = useContext(Favorites);
  const [index, setIndex] = useState<Product[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filters, setFilters] = useState(defaults);
  const compare = section === "compare";
  const saved = section === "saved";
  const regional = marketKeys.includes(section as Market);
  const path = section === "all" ? "/" : "/" + section;
  const { t, locale, url, label } = useLocale();
  const country = regional ? t(section as Market) : t("global");
  const hero = regional ? t("marketHero", country) : t("hero");
  const highlight = regional ? t("marketHighlight", country) : t("highlight");
  const title = compare ? t("compare") : saved ? t("saved") : hero + highlight;
  const description = compare
    ? t("compareDescription", total)
    : saved
    ? t("savedDescription")
    : regional
    ? t("marketDescription", country, total)
    : t("homeDescription", total);
  useEffect(() => {
    if (!router.isReady) return;
    setFilters(readFilters(router.query));
  }, [router.isReady, router.query]);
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
  function update(changes: Partial<Filter>) {
    const next = { ...filters, limit: perPage, ...changes };
    setFilters(next);
    const query: Record<string, string> = {};
    (Object.keys(next) as (keyof Filter)[]).forEach((k) => {
      if (next[k] !== defaults[k])
        query[k] =
          k === "category" ? departmentKey(next.category) : String(next[k]);
    });
    router.replace({ pathname: path, query }, undefined, {
      shallow: true,
      scroll: false,
    });
  }
  const results = useMemo(() => {
    const query = normalize(q);
    const list = (index || initial).filter(
      (p) =>
        inSection(p, section, ids) &&
        (category === "全部" || p.category === category) &&
        (!query ||
          normalize(
            [
              p.id,
              p.name,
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
        regional ? current(p, section).price : p.offers[0].cny;
      list.sort(
        (a, b) => (price(a) - price(b)) * (order === orders[1] ? 1 : -1)
      );
    } else if (order === orders[3])
      list.sort((a, b) => b.offers.length - a.offers.length);
    else if (saved) list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    return list;
  }, [section, index, initial, ids, category, order, regional, saved, q]);
  // Report the settled result count, never the visitor's raw search text.
  useEffect(() => {
    if (!q.trim() || !index) return;
    const timer = window.setTimeout(
      () => track("catalog_search", { result_count: results.length, section }),
      750
    );
    return () => window.clearTimeout(timer);
  }, [q, index, results.length, section]);
  const shown = results.slice(0, limit);
  const marketQuery = {
    ...(q && { q }),
    ...(category !== "全部" && { category: departmentKey(category) }),
    ...(order !== orders[0] && { order }),
  };
  const pageTitle =
    section === "all"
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
        };
  return (
    <div className="world">
      <Seo
        title={pageTitle}
        path={path}
        description={description}
        schema={schema}
      />
      <Header query={q} search={(value) => update({ q: value })} />
      <main className="world-wrap">
        {!saved && !compare ? (
          <section className="world-hero">
            <div className="hero-text">
              <h1>
                {hero}
                <span>{highlight}</span>
              </h1>
              <p>{description}</p>
            </div>
            <nav className="markets" aria-label={t("market")}>
              <Link
                href={{ pathname: "/", query: marketQuery }}
                prefetch={false}
              >
                <a aria-current={section === "all" ? "page" : undefined}>
                  <Icon name="globe" size={18} />
                  {t("global")}
                </a>
              </Link>
              {marketKeys.map((key) => (
                <Link
                  href={{ pathname: "/" + key, query: marketQuery }}
                  prefetch={false}
                  key={key}
                >
                  <a aria-current={key === section ? "page" : undefined}>
                    <Flag code={key} />
                    {t(key)}
                  </a>
                </Link>
              ))}
            </nav>
          </section>
        ) : (
          <section className="world-intro">
            <h1>{title}</h1>
            <p>{description}</p>
          </section>
        )}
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
              {orders.map((o) => (
                <option key={o} value={o}>
                  {t(o)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {(q || category !== "全部" || order !== orders[0]) && (
          <div className="results-line">
            <span>
              {q && `“${q}” · `}
              {index ? t("results", results.length) : t("loading")}
              {!regional &&
                (order === orders[1] || order === orders[2]) &&
                " · " + t("sorted")}
            </span>
            <button onClick={() => update(defaults)}>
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
                  section={section}
                  priority={i < 4}
                />
              ))}
            </div>
          )
        ) : (
          <div className="world-empty">
            {index ? (
              <>
                <h2>{saved && !ids.length ? t("empty") : t("noResults")}</h2>
                {saved && !ids.length ? (
                  <Link href="/">{t("discover")} →</Link>
                ) : (
                  <button onClick={() => update(defaults)}>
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
      <Footer meta={meta} />
    </div>
  );
}
