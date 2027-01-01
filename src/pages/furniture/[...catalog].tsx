import ShareButton from "@/components/world/ShareButton";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useCatalog } from "@/components/world/useCatalog";
import HistorySearchLink from "@/components/world/HistorySearchLink";
import { Footer, Header, Seo } from "@/components/world/Shell";
import { Icon } from "@/components/world/Icon";
import MarketPicker from "@/components/world/MarketPicker";
import SeriesTile from "@/components/world/SeriesTile";
import { FitForm, SpaceLimits } from "@/components/world/SpaceFit";
import { useMarket } from "@/components/world/useMarket";
import { useSearchAnalytics } from "@/components/world/useSearchAnalytics";
import {
  browseFurniture,
  catalogQuery,
  CatalogState,
  arrangeCatalog,
  FurnitureFilter,
  initialFilters,
  kindLabel,
  orders,
  pageSize,
  readCatalog,
  roomFor,
  roomTypes,
  signals,
} from "@/furniture";
import { languages, useLocale } from "@/i18n";
import css from "@/styles/furniture.module.css";
import {
  event as track,
  FurnitureAction,
  furnitureFilter,
  itemEvent,
} from "@/utils/ga";
import { productHref } from "@/fit";
import { budgetValue } from "@/planning";
import { getFurniture, furnitureRoutes } from "@/utils/worldData";
import {
  Market,
  furniturePath,
  marketDates,
  marketKeys,
  marketLink,
  markets,
} from "@/world";

type Props = ReturnType<typeof getFurniture>;
export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      furnitureRoutes.map(({ path }) => ({
        locale,
        params: { catalog: path.split("/").slice(2) },
      }))
    ),
    fallback: false,
  };
}
export function getStaticProps({ params }: { params: { catalog: string[] } }) {
  const path = "/furniture/" + params.catalog.join("/");
  const route = furnitureRoutes.find((r) => r.path === path);
  if (!route) return { notFound: true };
  return { props: getFurniture(route.market, route.room) };
}

const roomText = {
  living: ["furnitureLiving", "roomLiving", "measureLiving"],
  bedroom: ["furnitureBedroom", "roomBedroom", "measureBedroom"],
  work: ["furnitureWork", "roomWork", "measureWork"],
  dining: ["furnitureDining", "roomDining", "measureDining"],
  storage: ["furnitureStorage", "roomStorage", "measureStorage"],
  decor: ["furnitureDecor", "roomDecor", "measureDecor"],
} as const;
const signalName = {
  fresh: "furnitureFresh",
  bestseller: "furnitureHot",
  lower: "furnitureReduced",
  low: "furnitureLow",
} as const;
const sortName = {
  featured: "featured",
  ascending: "low",
  descending: "high",
} as const;

function PriceLimit({
  market,
  limit,
  change,
}: {
  market: Market;
  limit?: number;
  change: (value?: number) => void;
}) {
  const { t } = useLocale();
  const [draft, edit] = useState<string>();
  const value = draft ?? String(limit || "");
  const invalid = !!value && !budgetValue(value, market);
  function input(raw: string) {
    edit(raw);
    const next = budgetValue(raw, market);
    if (!raw || next) change(next);
  }
  return (
    <div className={css.price} data-active={!!limit}>
      <span>{markets[market].symbol}</span>
      <input
        type="text"
        inputMode={market === "jp" ? "numeric" : "decimal"}
        enterKeyHint="done"
        maxLength={14}
        placeholder={t("maxPrice")}
        aria-label={t("maxPrice") + " · " + markets[market].currency}
        aria-invalid={invalid}
        value={value}
        onChange={(e) => input(e.target.value)}
        onBlur={() => edit(undefined)}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {value && (
        <button
          type="button"
          aria-label={t("clearBudget")}
          onClick={() => input("")}
        >
          <Icon name="close" size={16} />
        </button>
      )}
      {invalid && <small role="alert">{t("furniturePriceHint")}</small>}
    </div>
  );
}

export default function FurniturePage(props: Props) {
  return <Catalog key={furniturePath(props.market, props.room)} {...props} />;
}

function isFiltered({
  q,
  kind,
  max,
  space,
  preview,
  signal,
  sort,
}: FurnitureFilter) {
  return !!(
    q ||
    kind ||
    max ||
    space ||
    preview ||
    signal ||
    sort !== "featured"
  );
}
function Catalog({ market, room, roomLinks, meta, initial, summary }: Props) {
  const router = useRouter();
  const { t, locale, url, label, amount } = useLocale();
  useMarket(market);
  const path = furniturePath(market, room);
  const regionPath = (key: Market) =>
    furniturePath(
      key,
      roomLinks[key].find((r) => r === room)
    );
  const [filters, setFilters] = useState<CatalogState>({
    ...initialFilters,
    room,
  });
  const [fitOpen, setFitOpen] = useState(false);
  const fitButton = useRef<HTMLButtonElement>(null);
  const { space, kind, preview, signal, max, q, sort, limit } = filters;
  const paused = !meta.furniture?.[market];
  const { available, starting, count3D, count: total } = summary;
  const types = roomTypes(room).filter(
    (type) => type === kind || summary.types.includes(type)
  );
  const heading =
    room === "all"
      ? t(paused ? "furnitureNav" : "furnitureHeading")
      : t(roomText[room][1]);
  const hint = room === "all" ? "" : t(roomText[room][2]);
  const place = t(
    market === "us"
      ? "furniturePlaceUS"
      : market === "gb"
      ? "furniturePlaceGB"
      : "furniturePlace",
    t(market)
  );
  const title =
    room === "all"
      ? t(paused ? "furnitureLowTitle" : "furnitureTitle", place)
      : t("roomCollectionTitle", place, heading);
  const from = starting
    ? t(
        "roomFrom",
        starting.kind === "bed"
          ? t("roomBeds")
          : starting.kind === "table"
          ? t("roomTables")
          : label(kindLabel(starting.kind)),
        amount(market, starting.offer.price)
      )
    : "";
  const description = paused
    ? t("furnitureNoData") +
      " " +
      t(market) +
      " · " +
      t("furnitureSummary", total, count3D)
    : room === "all"
    ? t("furnitureIntro", place, total, count3D)
    : t(
        "roomCollectionIntro",
        place,
        heading,
        total,
        from ? from + t("roomPeriod") : "",
        count3D,
        hint
      );
  // The initial groups include every swatch and are already in the HTML.
  // Fetch the market slice only for interactions that require more articles.
  const filtered = isFiltered(filters);
  const hasFilters = filtered || room !== "all";
  const needsIndex = filtered || limit > pageSize;
  const {
    items: catalog,
    failed,
    retry,
    warm,
  } = useCatalog(market, meta.version, needsIndex || fitOpen);
  const items = useMemo(
    () => catalog && arrangeCatalog(catalog, market),
    [catalog, market]
  );
  // Paging only reveals more groups. Reuse the existing filtered groups and
  // their swatches until the visitor changes a filter or the active market.
  const matches = useMemo(
    () =>
      items && needsIndex
        ? browseFurniture(items, market, {
            room,
            kind,
            preview,
            signal,
            max,
            q,
            sort,
            space,
          })
        : undefined,
    [
      items,
      needsIndex,
      market,
      room,
      kind,
      preview,
      signal,
      max,
      q,
      sort,
      space,
    ]
  );
  const groups = matches?.groups || initial;
  const count = matches?.count ?? total;
  const series = matches?.groups.length ?? summary.series;
  const loading = needsIndex && !matches;
  const planningRoom = room !== "all" ? room : kind ? roomFor(kind) : "living";
  const intent =
    planningRoom === "living" || planningRoom === "decor"
      ? "lounge"
      : planningRoom;
  useSearchAnalytics(q || "", loading ? undefined : count, "furniture", market);
  const { isReady, events } = router;
  useEffect(() => {
    if (!isReady) return;
    // Local edits are already reflected in state. A slower shallow route
    // completion must never overwrite a more recent keystroke or tap.
    function restore() {
      const query = Object.fromEntries(
        new URLSearchParams(window.location.search)
      );
      setFilters(readCatalog(query, market, room));
    }
    function navigate(_url: string, { shallow }: { shallow: boolean }) {
      if (!shallow) restore();
    }
    restore();
    events.on("routeChangeComplete", navigate);
    return () => events.off("routeChangeComplete", navigate);
  }, [isReady, events, market, room]);

  const roomQuery = useMemo(
    () => catalogQuery({ ...filters, kind: undefined, limit: pageSize }),
    [filters]
  );
  function update(changes: Partial<CatalogState>, action?: FurnitureAction) {
    const next = { ...filters, limit: pageSize, ...changes };
    if (action) furnitureFilter(market, action, next);
    setFilters(next);
    router.replace({ pathname: path, query: catalogQuery(next) }, undefined, {
      shallow: true,
      scroll: false,
    });
  }
  function closeFit() {
    setFitOpen(false);
    fitButton.current?.focus({ preventScroll: true });
  }
  function clear() {
    setFitOpen(false);
    if (room !== "all") {
      furnitureFilter(market, "reset", initialFilters);
      router.push(furniturePath(market), undefined, { scroll: false });
      return;
    }
    update(
      {
        ...initialFilters,
        q: "",
        max: undefined,
        kind: undefined,
        space: undefined,
        signal: undefined,
        preview: false,
      },
      "reset"
    );
  }
  const schema = {
    "@type": "CollectionPage",
    name: title,
    description,
    url: url(path),
    inLanguage: locale,
    ...(room !== "all" && {
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: t("furnitureNav") + " · " + t(market),
            item: url(furniturePath(market)),
          },
          { "@type": "ListItem", position: 2, name: heading, item: url(path) },
        ],
      },
    }),
    mainEntity: {
      "@type": "ItemList",
      itemListElement: initial.map(([p], i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: p.name,
        url: url("/product/" + p.id),
      })),
    },
  };
  return (
    <div className="world discovery">
      <Seo
        title={title}
        path={path}
        description={description}
        schema={schema}
      />
      <Header
        market={market}
        query={q || ""}
        search={(q) => update({ q })}
        marketPicker={
          <MarketPicker
            compact
            market={market}
            onChange={(next) =>
              router.push({
                pathname: regionPath(next),
                query: catalogQuery({
                  ...filters,
                  max: undefined,
                  limit: pageSize,
                }),
              })
            }
          />
        }
      />
      <main className={"world-wrap " + css.catalog}>
        <div className={css.heading}>
          <div>
            <h1>
              {room !== "all" && locale !== "zh-CN"
                ? t(roomText[room][0])
                : heading}
            </h1>
            <p>
              <span className={css.summary}>
                <strong>{t(market)}</strong> ·{" "}
                {t("furnitureSummary", total, count3D)}
              </span>
              {starting &&
                !q &&
                !kind &&
                !signal &&
                !preview &&
                !max &&
                !space && (
                  <Link
                    prefetch={false}
                    href={productHref(starting.product.id, market)}
                  >
                    <a
                      className={css.from}
                      title={starting.product.name}
                      onClick={() =>
                        itemEvent(
                          "select_item",
                          starting.product,
                          starting.offer,
                          { item_list_id: "furniture" }
                        )
                      }
                    >
                      {from}
                      <Icon name="right" size={13} />
                    </a>
                  </Link>
                )}
              <span className={css.share}>
                <ShareButton
                  compact
                  kind="collection"
                  path={path}
                  title={title}
                />
              </span>
            </p>
          </div>
          <Link
            href={"/room-studio?market=" + market + "&intent=" + intent}
            prefetch={false}
          >
            <a className={css.plan}>
              <Icon name="layers" size={18} />
              {t("roomStudio")}
              <Icon name="right" size={15} />
            </a>
          </Link>
        </div>
        {paused ? (
          <p className={css.refresh}>{t("furnitureNoData")}</p>
        ) : (
          <nav className={css.rooms} aria-label={t("furnitureHeading")}>
            {roomLinks[market].map((key) => {
              const next = key === room ? "all" : key;
              return (
                <Link
                  key={key}
                  href={{
                    pathname: furniturePath(market, next),
                    query: roomQuery,
                  }}
                  prefetch={false}
                  scroll={false}
                >
                  <a
                    data-active={key === room}
                    title={key === room ? t("furnitureAll") : undefined}
                    onClick={() =>
                      furnitureFilter(market, "room", {
                        ...filters,
                        kind: undefined,
                        room: next,
                      })
                    }
                  >
                    <span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={"/furniture/" + key + ".webp"}
                        srcSet={
                          "/thumb/rooms/" +
                          key +
                          ".webp 320w, /furniture/" +
                          key +
                          ".webp 540w"
                        }
                        sizes="(max-width: 760px) 124px, 170px"
                        decoding="async"
                        alt=""
                        width="540"
                        height="336"
                      />
                      {room === key && (
                        <i>
                          <Icon name="check" size={15} />
                        </i>
                      )}
                    </span>
                    {t(roomText[key][0])}
                  </a>
                </Link>
              );
            })}
          </nav>
        )}
        <div className={css.filters}>
          <label className={css.select} data-active={!!kind}>
            <select
              onFocus={warm}
              value={kind || ""}
              aria-label={t("furnitureTypes")}
              onChange={(e) =>
                update(
                  { kind: types.find((k) => k === e.target.value) },
                  "type"
                )
              }
            >
              <option value="">{t("furnitureTypes")}</option>
              {types.map((key) => (
                <option value={key} key={key}>
                  {label(kindLabel(key))}
                </option>
              ))}
            </select>
            <Icon name="down" size={16} />
          </label>
          <label className={css.select} data-active={!!signal}>
            <select
              onFocus={warm}
              value={signal || ""}
              aria-label={t("furnitureFilter")}
              onChange={(e) =>
                update(
                  { signal: signals.find((s) => s === e.target.value) },
                  "signal"
                )
              }
            >
              <option value="">{t("furnitureFilter")}</option>
              {signals
                .filter((s) => s === signal || available.includes(s))
                .map((key) => (
                  <option value={key} key={key}>
                    {t(signalName[key])}
                  </option>
                ))}
            </select>
            <Icon name="down" size={16} />
          </label>
          <PriceLimit
            market={market}
            limit={max}
            change={(max) => update({ max })}
          />
          <button
            className={css.toggle}
            type="button"
            aria-pressed={!!preview}
            onClick={() => update({ preview: !preview }, "preview")}
          >
            <Icon name="cube" size={18} />
            {t("furniture3D")}
          </button>
          <button
            type="button"
            className={css.toggle}
            ref={fitButton}
            aria-expanded={fitOpen}
            aria-controls={fitOpen ? "fit-form" : undefined}
            data-active={!!space}
            title={t("fitTitle")}
            onClick={() => {
              if (!fitOpen)
                track("open_fit", { market, placement: "furniture" });
              setFitOpen(!fitOpen);
            }}
          >
            <Icon name="ruler" size={17} />
            {t("fitTrigger")}
          </button>
          <label className={css.order}>
            <Icon name="sort" size={18} />
            <select
              onFocus={warm}
              aria-label={t("sort")}
              value={sort}
              onChange={(e) =>
                update(
                  {
                    sort:
                      orders.find((s) => s === e.target.value) || "featured",
                  },
                  "sort"
                )
              }
            >
              {orders.map((s) => (
                <option key={s} value={s}>
                  {t(sortName[s])}
                </option>
              ))}
            </select>
            <Icon name="down" size={15} />
          </label>
        </div>
        {fitOpen && (
          <FitForm
            key={JSON.stringify(space)}
            initial={space}
            market={market}
            candidates={
              items &&
              browseFurniture(items, market, {
                ...filters,
                space: undefined,
              }).groups.flat()
            }
            onClose={closeFit}
            onApply={(space) => {
              closeFit();
              update({ space }, "fit");
            }}
          />
        )}
        <div className={css.status}>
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
              t("groupCount", series, count)
            )}
          </span>
          {space && (
            <SpaceLimits
              space={space}
              clear={() => update({ space: undefined }, "fit")}
            />
          )}
          {hasFilters ? (
            <button className={css.reset} type="button" onClick={clear}>
              <Icon name="reset" size={15} />
              {t("clear")}
            </button>
          ) : (
            <span>{t("checked", marketDates(market, meta))}</span>
          )}
        </div>
        {groups.length ? (
          <div className="product-grid" aria-busy={loading && !failed}>
            {groups.slice(0, limit).map((products, i) => {
              if (loading && filtered)
                return failed ? null : (
                  <div
                    key={products[0].id}
                    className={css.pending}
                    aria-hidden="true"
                  />
                );
              const groupKey = ["furniture", market, sort, products[0].id].join(
                "/"
              );
              return (
                <SeriesTile
                  key={groupKey}
                  groupKey={groupKey}
                  market={market}
                  meta={meta}
                  products={products}
                  priority={i < 2}
                  space={space}
                  furniture
                />
              );
            })}
          </div>
        ) : (
          <div className={css.empty}>
            <Icon name="search" size={32} />
            <h2>{t("furnitureNoMatch")}</h2>
            <p>{t("furnitureTip")}</p>
            <HistorySearchLink section={market} query={q} catalog={catalog} />
            <button type="button" onClick={clear}>
              {t("clear")}
            </button>
          </div>
        )}
        {limit < series && (
          <button
            type="button"
            className="load-more"
            disabled={loading}
            onClick={() => {
              warm();
              update({ limit: limit + pageSize });
            }}
          >
            {t("more")}{" "}
            <span>
              {limit} / {series}
            </span>
            <Icon name="down" size={16} />
          </button>
        )}
        <aside className={css.notes}>
          {hint && <p className={css.hint}>{hint}</p>}
          <p>
            {t("furnitureRule")}{" "}
            <Link prefetch={false} href={marketLink(market)}>
              {t("furnitureLow")}
            </Link>
          </p>
          <nav aria-label={t("market")}>
            {marketKeys.map((key) =>
              key === market ? (
                <strong key={key}>{t(key)}</strong>
              ) : (
                <Link key={key} href={regionPath(key)} prefetch={false}>
                  {t(key)}
                </Link>
              )
            )}
          </nav>
        </aside>
      </main>
      <Footer meta={meta} market={market} />
    </div>
  );
}
