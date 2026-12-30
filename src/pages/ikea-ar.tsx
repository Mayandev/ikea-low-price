import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import {
  arPath,
  arVariant,
  defaultGap,
  furnitureType,
  hasModel,
  layout,
  Measured,
} from "@/ar";
import { arGuide } from "@/arGuide";
import { levels, readMax } from "@/budget";
import { axes, fits, productHref, readSpace, spaceQuery, Space } from "@/fit";
import { useLocale } from "@/i18n";
import { current, inSection } from "@/world";
import { getArCatalog } from "@/utils/worldData";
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

const path = "/ikea-ar";
const batch = 12;
const types = ["all", "sofas", "tables", "storage", "beds", "seating"] as const;

// Show one of each series first, with the two examples followed by other models.
function featured(items: Measured[]) {
  const seen = new Set<string>();
  const score = (p: Measured) => {
    if (!hasModel(p)) return 4;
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
}: ReturnType<typeof getArCatalog>) {
  const router = useRouter();
  const market = useMarket();
  const { t, locale, url, productLabel, money, amount, terms } = useLocale();
  const copy = arGuide[locale];
  const variant = (p: Measured) =>
    arVariant(p, market, locale) || productLabel(p);
  const cm = (n: number) => n.toLocaleString(locale) + " cm";
  const [limit, setLimit] = useState(batch);
  const [editing, setEditing] = useState(false);
  const fitButton = useRef<HTMLButtonElement>(null);
  const space = readSpace(router.query);
  const requested = readMax(router.query.max, market);
  const max = levels[market].includes(requested) ? requested : 0;
  const models = router.query.models === "1";
  const cheapest = router.query.sort === "low";
  const local = featured(items.filter((p) => inSection(p, market)));
  const categories = types.filter(
    (type) => type === "all" || local.some((p) => furnitureType(p) === type)
  );
  const selected =
    categories.find((type) => router.query.type === type) || "all";
  const example = local.find((p) => p.name === "KNARREVIK");
  const second = local.find((p) => p.name === "BAGGEBO" && hasModel(p));
  const pair = example && second && [example, second];
  const price = (p: Measured) => current(p, market).price;
  const candidates = local.filter(
    (p) =>
      (selected === "all" || furnitureType(p) === selected) &&
      (!max || price(p) <= max) &&
      (!models || hasModel(p))
  );
  const matches = candidates.filter((p) => fits(p.size, space));
  if (cheapest) matches.sort((a, b) => price(a) - price(b));
  const visible = matches.slice(0, limit);

  function update(changes: Record<string, string | undefined>) {
    const query: typeof router.query = { ...router.query, market, ...changes };
    for (const key of Object.keys(query)) if (!query[key]) delete query[key];
    setLimit(batch);
    router.replace({ pathname: path, query }, undefined, {
      shallow: true,
      scroll: false,
    });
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
        title={copy.title}
        description={copy.description}
        path={path}
        image="/ar-room.webp"
        schema={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: copy.title,
          description: copy.description,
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
              update({ market: key, max: undefined, type: undefined })
            }
          />
        }
      />
      <main className={"world-wrap " + css.page}>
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
              <button
                key={type}
                type="button"
                aria-pressed={type === selected}
                onClick={() =>
                  update({ type: type === "all" ? undefined : type })
                }
              >
                {copy.types[type]}
              </button>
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
            <label>
              <input
                type="checkbox"
                checked={models}
                onChange={() => update({ models: models ? undefined : "1" })}
              />
              {copy.models}
            </label>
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
                        <span className={css.badge} data-model={hasModel(p)}>
                          {t(hasModel(p) ? "arModel" : "arFrame")}
                        </span>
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
                        <PriceTag value={money(offer)} />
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
                    models: undefined,
                    type: undefined,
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
          {visible.length < matches.length && (
            <button
              className="load-more"
              onClick={() => setLimit(limit + batch)}
            >
              {t("more")}{" "}
              <span>
                {visible.length} / {matches.length}
              </span>
            </button>
          )}
        </section>
        {pair && (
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
        <section className={css.faq}>
          <h2>{copy.questions}</h2>
          {copy.answers.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      </main>
      <Footer meta={meta} market={market} />
    </div>
  );
}
