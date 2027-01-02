import { thumbnailFor } from "@/thumb";
import PriceTag from "@/components/PriceTag";
import Link from "next/link";
import { event as track, itemEvent } from "@/utils/ga";
import { useRouter } from "next/router";
import { useState, useMemo } from "react";
import { useCatalog } from "@/components/world/useCatalog";
import { directoryGroups, DirectoryItem } from "@/directory";
import MarketPicker from "@/components/world/MarketPicker";
import { useMarket } from "@/components/world/useMarket";
import { descriptionLanguage } from "@/components/world/Alternatives";
import {
  Department,
  Market,
  departments,
  departmentKeys,
  departmentKey,
  departmentPath,
  formatId,
} from "@/world";
import { getDepartment } from "@/utils/worldData";
import { Footer, Header, Seo } from "@/components/world/Shell";
import { Icon } from "@/components/world/Icon";

import { languages, useLocale } from "@/i18n";
export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      departmentKeys.map((department) => ({ locale, params: { department } }))
    ),
    fallback: false,
  };
}
export function getStaticProps({
  params,
  locale,
}: {
  params: { department: Department };
  locale?: string;
}) {
  return { props: getDepartment(departments[params.department], locale) };
}

function Thumbnail({ item }: { item: DirectoryItem }) {
  const [failed, setFailed] = useState<string[]>([]);
  const thumbnail = thumbnailFor(item.image, item.id);
  const src = [thumbnail, item.image.replace("?f=xs", "?f=xxs")].find(
    (s) => s && !failed.includes(s)
  );
  if (!src) return null;
  // Original thumbnails from the local snapshot or IKEA's small-image CDN.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="directory-thumb"
      src={src}
      alt=""
      width={64}
      height={64}
      loading="lazy"
      onError={() => setFailed((previous) => previous.concat(src))}
    />
  );
}

function Row({
  item,
  family,
  variant,
  global,
}: {
  item: DirectoryItem;
  family?: DirectoryItem[];
  variant?: boolean;
  global: boolean;
}) {
  const { t, money, locale, terms, unit, join } = useLocale();
  const { offer, id, markets } = item;
  const title = locale === "zh-CN" && item.cnName ? item.cnName : item.name;
  const regions = family && new Set(family.flatMap((p) => p.markets)).size;
  const morePrices = family?.some(
    (p) => p.offer.key !== offer.key || p.offer.price !== offer.price
  );
  const content = (
    <>
      <Thumbnail item={item} />
      <span className="directory-info">
        {!variant && <b>{title}</b>}
        {family ? (
          <span className="series-meta">
            {t("articleCount", family.length)}
            {global && regions && regions > 1
              ? " · " + t("countries", regions)
              : null}
          </span>
        ) : (
          <>
            <span lang={descriptionLanguage(offer.key)}>
              {offer.description}
            </span>
            <small>
              {formatId(id)}
              {global &&
                markets.length > 1 &&
                " · " + join(markets.map((m) => t(m)))}
            </small>
          </>
        )}
      </span>
      <span className="directory-cost">
        {global && <small>{t(offer.key)}</small>}
        {terms(offer) && <small>{terms(offer)}</small>}
        <span>
          {morePrices && (locale === "en" || locale === "de-DE") && t("from")}
          <PriceTag offer={offer} value={money(offer)} />
          {morePrices && (locale === "zh-CN" || locale === "ja") && t("from")}
        </span>
        {offer.unit && <small>/ {unit(offer.unit)}</small>}
      </span>
      <Icon name={family ? "down" : "right"} size={16} />
    </>
  );
  if (family) return <summary className="directory-line">{content}</summary>;
  return (
    <Link href={"/product/" + id + "?market=" + offer.key} prefetch={false}>
      <a
        className="directory-line"
        onClick={() =>
          itemEvent("select_item", item, offer, {
            item_list_id: "directory",
          })
        }
      >
        {content}
      </a>
    </Link>
  );
}

export default function Directory({
  name,
  meta,
  total,
  groups,
  market: initialMarket,
}: ReturnType<typeof getDepartment>) {
  const { t, label: translate, join, url, locale } = useLocale();
  const router = useRouter();
  const market = useMarket();
  const global = router.query.market === "all";
  const scope = global ? "all" : market;
  const switching = scope !== initialMarket;
  const { items, failed, retry } = useCatalog(scope, meta.version, switching);
  const loading = switching && !items;
  const { sections, series, count, other } = useMemo(
    () => directoryGroups(loading ? [] : groups, scope, items),
    [loading, groups, scope, items]
  );
  const title = t("directoryTitle", translate(name));
  const path = departmentPath(name);
  const description = t(
    "directoryDescription",
    total,
    translate(name),
    join(groups.slice(0, 3).map((g) => translate(g.label)))
  );
  function select(key: Market | "all") {
    router.replace({ pathname: path, query: { market: key } }, undefined, {
      scroll: false,
      shallow: true,
    });
  }
  return (
    <div className="world">
      <Seo
        path={path}
        title={title + " | " + t("brand")}
        description={description}
        schema={{
          "@type": "CollectionPage",
          url: url(path),
          inLanguage: locale,
          name: title,
          description,
        }}
      />
      <Header market={market} share={{ path, title }} />
      <main className="world-wrap directory">
        <section className="world-intro">
          <strong className="eyebrow">IKEA Low Price · {t("directory")}</strong>
          <h1>{title}</h1>
          <div className="market-info">
            <MarketPicker
              market={market}
              onChange={select}
              all={{ active: global, select: () => select("all") }}
            />
            <span aria-live="polite">
              {failed ? (
                <>
                  {t("failed")}{" "}
                  <button type="button" onClick={retry}>
                    {t("retry")}
                  </button>
                </>
              ) : loading ? (
                t("loading")
              ) : (
                t("seriesCount", series, count)
              )}
            </span>
            {!global && (
              <Link
                prefetch={false}
                href={{
                  pathname: "/",
                  query: { category: departmentKey(name), market },
                }}
              >
                <a className="browse-gallery">
                  <Icon name="all" size={16} />
                  {t("gallery")}
                </a>
              </Link>
            )}
          </div>
          {global && <p>{t("directoryGlobal")}</p>}
        </section>
        {!!sections.length && (
          <nav aria-label={t("directory")}>
            {sections.map(({ label, rows, id }) => (
              <a key={id} href={"#" + id}>
                {translate(label)} <span>{rows.length}</span>
              </a>
            ))}
          </nav>
        )}
        {!loading && !sections.length && (
          <p className="world-empty">{t("noResults")}</p>
        )}
        {sections.map(({ label, rows, id }) => (
          <section id={id} key={scope + id}>
            <h2>{translate(label)}</h2>
            <ul>
              {rows.map((variants) => (
                <li key={variants[0].name}>
                  {variants.length === 1 ? (
                    <Row item={variants[0]} global={global} />
                  ) : (
                    <details
                      className="directory-family"
                      onToggle={(e) => {
                        if (e.currentTarget.open)
                          track("expand_series", {
                            market: scope,
                            category: departmentKey(name),
                            variant_count: variants.length,
                          });
                      }}
                    >
                      <Row
                        item={variants[0]}
                        family={variants}
                        global={global}
                      />
                      {variants.map((item) => (
                        <Row
                          key={item.id}
                          item={item}
                          variant
                          global={global}
                        />
                      ))}
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {/* Keep an accessible, crawlable route to out-of-market articles even without JS. */}
        {!!other.length && (
          <details className="directory-index" key={name + scope}>
            <summary>
              <Icon name="down" size={16} />
              {t("otherNumbers", total - count)}
            </summary>
            {other.map(({ label, name: seriesName, ids }) => (
              <div key={label + ":" + seriesName}>
                <b>
                  {seriesName} · {translate(label)}
                </b>
                {ids.map((id) => (
                  <Link key={id} href={"/product/" + id} prefetch={false}>
                    {formatId(id)}
                  </Link>
                ))}
              </div>
            ))}
          </details>
        )}
      </main>
      <Footer meta={meta} market={global ? undefined : market} />
    </div>
  );
}
