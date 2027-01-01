import { localQuery, readLocal } from "@/localFilters";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import {
  arPath,
  arVariant,
  defaultGap,
  furnitureType,
  layout,
  Measured,
} from "@/ar";
import { batch, catalogPath } from "../../scripts/arCatalog";
import { directoryCopy, arGuide } from "@/arGuide";
import { levels, readMax } from "@/budget";
import { axes, fits, productHref, readSpace, spaceQuery, Space } from "@/fit";
import { useLocale } from "@/i18n";
import { current, inSection, marketKeys } from "@/world";
import { CatalogRoute, getArCatalog } from "@/utils/worldData";
import { event as track, itemEvent } from "@/utils/ga";
import PriceTag from "@/components/PriceTag";
import ArButton from "@/components/world/ArButton";
import { Icon } from "@/components/world/Icon";
import MarketPicker from "@/components/world/MarketPicker";
import { Footer, Header, Photo, Save, Seo } from "@/components/world/Shell";
import { FitForm, SpaceLimits } from "@/components/world/SpaceFit";
import { useMarket } from "@/components/world/useMarket";
import css from "@/styles/arFinder.module.css";

export function getStaticProps() {
  return { props: getArCatalog() };
}

const types = [
  "all",
  "sofas",
  "tables",
  "storage",
  "beds",
  "seating",
  "lighting",
  "organizers",
] as const;

// Show one of each series first, with the two examples followed by other models.
function featured(items: Measured[]) {
  const seen = new Set<string>();
  const score = (p: Measured) => {
    if (p.name === "KNARREVIK") return 0;
    if (p.name === "BAGGEBO" && p.label === "书柜") return 1;
    if (p.name === "GLOSTAD" && p.label === "沙发") return 2;
    return 3;
  };
  const first: Measured[] = [];
  const variants: Measured[] = [];
  for (const p of items.slice().sort((a, b) => score(a) - score(b))) {
    (seen.has(p.name) ? variants : first).push(p);
    seen.add(p.name);
  }
  return first.concat(variants);
}

export default function ArFinder({
  items,
  meta,
  catalog,
}: ReturnType<typeof getArCatalog> & { catalog?: CatalogRoute }) {
  const path = catalog?.path || "/ikea-ar";
  const router = useRouter();
  const market = useMarket(catalog?.market);
  const { t, locale, url, productLabel, money, amount, terms } = useLocale();
  const copy = arGuide[locale];
  const variant = (p: Measured) =>
    arVariant(p, market, locale) || productLabel(p);
  const cm = (n: number) => n.toLocaleString(locale) + " cm";
  const [editing, setEditing] = useState(false);
  const fitButton = useRef<HTMLButtonElement>(null);
  const localFilters = readLocal(router.query);
  const space = readSpace(localFilters);
  const requested = readMax(localFilters.max, market);
  const max = levels[market].includes(requested) ? requested : 0;
  const cheapest = router.query.sort === "low";
  const local = featured(items.filter((p) => inSection(p, market)));
  const categories = types.filter(
    (type) => type === "all" || local.some((p) => furnitureType(p) === type)
  );
  const selected =
    categories.find((type) => (catalog?.type ?? router.query.type) === type) ||
    "all";
  const example = local.find((p) => p.name === "KNARREVIK");
  const second = local.find((p) => p.name === "BAGGEBO");
  const pair = example && second && [example, second];
  const price = (p: Measured) => current(p, market).price;
  const collection = local.filter(
    (p) => selected === "all" || furnitureType(p) === selected
  );
  const candidates = collection.filter((p) => !max || price(p) <= max);
  const matches = candidates.filter((p) => fits(p.size, space));
  if (cheapest) matches.sort((a, b) => price(a) - price(b));
  const pages = Math.ceil(matches.length / batch);
  const page = Math.min(catalog?.page || 1, Math.max(1, pages));
  const visible = matches.slice((page - 1) * batch, page * batch);
  const widths = collection.map((p) => p.size.w);
  const width =
    Array.from(new Set([Math.min(...widths), Math.max(...widths)]))
      .map((w) => w.toLocaleString(locale))
      .join("–") + " cm";
  const directory = directoryCopy(
    locale,
    t(market),
    selected,
    page,
    collection.length,
    width,
    amount(market, Math.min(...collection.map(price)))
  );
  const { title, description } = catalog ? directory : copy;
  // Only carry user filters across pages. Market, type and page are in the path.
  const filters = {
    ...spaceQuery(space),
    ...(max && { max: String(max) }),
    ...(cheapest && { sort: "low" }),
  };
  function update(changes: Record<string, string | undefined>) {
    const query = localQuery({ ...filters, ...changes });
    router.replace(
      { pathname: catalogPath(market, selected), query },
      undefined,
      { scroll: !catalog }
    );
  }
  function closeFit() {
    setEditing(false);
    fitButton.current?.focus({ preventScroll: true });
  }
  function apply(next?: Space) {
    update({ w: undefined, d: undefined, h: undefined, ...spaceQuery(next) });
    closeFit();
  }
  return (
    <div className="world">
      <Seo
        title={title}
        description={description}
        path={path}
        image="/ar-room.webp"
        schema={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: title,
          description,
          url: url(path),
          inLanguage: locale,
          mainEntity: {
            "@type": "ItemList",
            itemListElement: visible.map((p, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: p.name + " " + variant(p),
              url: url("/product/" + p.id),
            })),
          },
        }}
      />
      <Header
        market={market}
        marketPicker={
          <MarketPicker
            market={market}
            onChange={(key) =>
              router.push({
                pathname: catalogPath(key),
                query: localQuery({
                  ...spaceQuery(space),
                  ...(cheapest && { sort: "low" }),
                }),
              })
            }
          />
        }
      />
      <main className={"world-wrap " + css.page}>
        {catalog ? (
          <section className={css.intro}>
            <Link href="/ikea-ar">
              <a>← {copy.heading}</a>
            </Link>
            <h1>{directory.heading}</h1>
            <p>
              <strong>{directory.summary}</strong> {directory.tip}
            </p>
          </section>
        ) : (
          <section className={css.hero}>
            <div>
              <h1>{copy.heading}</h1>
              <p>{copy.lead}</p>
              {example && (
                <div className={css.demo}>
                  <ArButton
                    key={example.id}
                    products={[example]}
                    market={market}
                  />
                  <small>
                    {copy.example} · {example.name}
                    <br />
                    {copy.caption}
                  </small>
                </div>
              )}
            </div>
            {example && (
              <div className={css.art}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/ar-room.webp"
                  width={1000}
                  height={760}
                  alt={example.name + " " + productLabel(example)}
                />
                <svg viewBox="0 0 1000 760" aria-hidden="true">
                  <path
                    d="M242 278V665 M226 278H258 M226 665H258 M294 688L588 740 M296 673L292 703 M590 725L586 755 M592 739L805 620H900"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                  />

                  <text x="215" y="484" textAnchor="end">
                    {cm(example.size.h)}
                  </text>
                  <text x="845" y="596" textAnchor="middle">
                    {cm(example.size.w)}
                  </text>
                </svg>
              </div>
            )}
          </section>
        )}
        <section aria-labelledby="ar-items">
          <div className={css.toolbar}>
            <h2 id="ar-items">{copy.items}</h2>
            <div className={css.filters}>
              <button
                className="fit-trigger"
                type="button"
                ref={fitButton}
                data-active={!!space}
                aria-expanded={editing}
                aria-controls={editing ? "fit-form" : undefined}
                onClick={() => {
                  if (!editing)
                    track("open_fit", { market, placement: "ikea-ar" });
                  setEditing(!editing);
                }}
              >
                <Icon name="ruler" size={18} />
                {t("fitTrigger")}
              </button>
              <select
                aria-label={t("maxPrice")}
                value={max || ""}
                onChange={(e) => update({ max: e.target.value || undefined })}
              >
                <option value="">{t("maxPrice")}</option>
                {levels[market].map((n) => (
                  <option key={n} value={n}>
                    {t("within", amount(market, n, true))}
                  </option>
                ))}
              </select>
              <select
                aria-label={t("sort")}
                value={cheapest ? "low" : "featured"}
                onChange={(e) =>
                  update({ sort: e.target.value === "low" ? "low" : undefined })
                }
              >
                <option value="featured">{t("featured")}</option>
                <option value="low">{t("low")}</option>
              </select>
            </div>
          </div>
          <div className={css.types} role="group" aria-labelledby="ar-items">
            {categories.map((type) => (
              <Link
                key={type}
                href={{
                  pathname: catalogPath(market, type),
                  query: localQuery(filters),
                }}
                prefetch={false}
                scroll={!catalog}
              >
                <a aria-current={type === selected ? "page" : undefined}>
                  {copy.types[type]}
                </a>
              </Link>
            ))}
          </div>
          {editing && (
            <FitForm
              market={market}
              initial={space}
              candidates={candidates}
              onClose={closeFit}
              onApply={apply}
            />
          )}
          <div className={css.summary}>
            <span role="status">
              {t("results", matches.length)} · {copy.dimensions}
            </span>
            {space && <SpaceLimits space={space} clear={() => apply()} />}
          </div>
          <div className={css.grid}>
            {visible.map((p, i) => {
              const offer = current(p, market);
              return (
                <article key={p.id} className="ar-finder-card">
                  <Link
                    href={productHref(p.id, market, space)}
                    prefetch={false}
                  >
                    <a
                      onClick={() =>
                        itemEvent("select_item", p, offer, {
                          item_list_id: "ikea-ar",
                        })
                      }
                    >
                      <div className="photo">
                        <Photo product={p} priority={i < 4} />
                        <span className={css.badge}>{t("arModel")}</span>
                      </div>
                      <h3>
                        {p.name} <span>{variant(p)}</span>
                      </h3>
                      <p>
                        {axes
                          .map((axis) => p.size[axis].toLocaleString(locale))
                          .join(" × ")}{" "}
                        cm
                      </p>
                      <div className="tile-price">
                        {terms(offer) && <small>{terms(offer)}</small>}
                        <PriceTag offer={offer} value={money(offer)} />
                      </div>
                    </a>
                  </Link>
                  <Save product={p} offer={offer} meta={meta} />
                  <ArButton products={[p]} market={market} />
                </article>
              );
            })}
          </div>
          {!matches.length && (
            <p className={css.empty}>
              {t("noResults")}{" "}
              <button
                onClick={() =>
                  update({
                    max: undefined,
                    w: undefined,
                    d: undefined,
                    h: undefined,
                  })
                }
              >
                {t("clear")}
              </button>
            </p>
          )}
          {pages > 1 && (
            <nav className={css.pagination} aria-label={copy.items}>
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <Link
                  key={n}
                  href={{
                    pathname: catalogPath(market, selected, n),
                    query: localQuery(filters),
                  }}
                  prefetch={false}
                >
                  <a
                    aria-label={directory.pageLabel(n)}
                    aria-current={n === page ? "page" : undefined}
                    rel={
                      n === page - 1
                        ? "prev"
                        : n === page + 1
                        ? "next"
                        : undefined
                    }
                  >
                    {n}
                  </a>
                </Link>
              ))}
            </nav>
          )}
        </section>
        <nav className={css.regions} aria-label={t("market")}>
          <strong>{t("arFinder")}</strong>
          {marketKeys.map((key) => (
            <Link href={catalogPath(key)} prefetch={false} key={key}>
              <a aria-current={path === catalogPath(key) ? "page" : undefined}>
                {t(key)}
              </a>
            </Link>
          ))}
        </nav>
        {!catalog && pair && (
          <section className={css.pair}>
            <div>
              <h2>{copy.pair}</h2>
              <p>{copy.pairHint}</p>
              <Link href={arPath(pair, market, defaultGap)} prefetch={false}>
                <a>{copy.previewPair} →</a>
              </Link>
            </div>
            <div className={css.formula}>
              <span>
                {pair[0].name} + {pair[1].name}
              </span>
              <strong>
                {cm(pair[0].size.w)} + {cm(defaultGap)} + {cm(pair[1].size.w)} ={" "}
                <mark>{cm(layout(pair, defaultGap).size.w)}</mark>
              </strong>
            </div>
          </section>
        )}
        {!catalog && (
          <section className={css.faq}>
            <h2>{copy.questions}</h2>
            {copy.answers.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </section>
        )}
      </main>
      <Footer meta={meta} market={market} />
    </div>
  );
}
