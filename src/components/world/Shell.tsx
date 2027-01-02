import { thumbnailFor } from "@/thumb";
import useNearPhoto from "./useNearPhoto";
import { socialCard, socialPhoto } from "@/social";
import { localQuery } from "@/localFilters";
import { catalogPath } from "../../../scripts/arCatalog";
import { productHref, Space } from "@/fit";
import { TileFit } from "./SpaceFit";
import { rankPath } from "@/rankings";
import { Quantities, quantity } from "@/shopping";
import { ideaPath, scenes } from "@/ideas";
import { useMarket } from "./useMarket";
import { collections } from "@/budget";
import PriceTag from "@/components/PriceTag";
import { rememberPrices, clearWatches } from "@/watch";
import { event as track, itemEvent } from "@/utils/ga";
import { languages, locales, pageUrl, useLocale } from "@/i18n";
import {
  createContext,
  memo,
  useMemo,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { brandIcon, siteUrl } from "@/const";
import {
  Market,
  Offer,
  marketKeys,
  furniturePath,
  marketLink,
  marketDates,
  isMarket,
  departmentKeys,
  departments,
  Section,
  Product,
  current,
  Meta,
} from "@/world";
import { Icon } from "./Icon";
import ShareButton from "./ShareButton";

const storageKey = "ikea-low-price.saved";
const countsKey = storageKey + ".quantities";
export const Favorites = createContext({
  ids: [] as string[],
  quantities: {} as Quantities,
  toggle: (_id: string) => {},
  add: (_ids: string[]) => {},
  change: (_id: string, _n: number) => {},
});
export function FavoriteProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Quantities>({});
  useEffect(() => {
    function read(e?: StorageEvent) {
      if (e?.key && e.key !== storageKey && e.key !== countsKey) return;
      try {
        const raw = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if (Array.isArray(raw) && (e || raw.length))
          setIds(Array.from(new Set(raw.filter((v) => typeof v === "string"))));
        const counts = JSON.parse(localStorage.getItem(countsKey) || "{}");
        if (
          counts &&
          typeof counts === "object" &&
          (e || Object.keys(counts).length)
        )
          setQuantities(counts);
      } catch {
        /* Storage may be disabled. Keep session favorites available. */
      }
    }
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);
  const value = useMemo(() => {
    function store(next: string[], counts: Quantities) {
      setIds(next);
      setQuantities(counts);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
        localStorage.setItem(countsKey, JSON.stringify(counts));
      } catch {}
    }
    function add(items: string[]) {
      const fresh = Array.from(new Set(items)).filter(
        (id) => !ids.includes(id)
      );
      if (fresh.length) store([...fresh, ...ids], quantities);
    }
    function toggle(id: string) {
      if (!ids.includes(id)) return add([id]);
      const counts = { ...quantities };
      delete counts[id];
      clearWatches(id);
      track("remove_from_wishlist", { item_id: id, items: [{ item_id: id }] });
      store(
        ids.filter((i) => i !== id),
        counts
      );
    }
    function change(id: string, n: number) {
      if (ids.includes(id) && n === quantity(n)) {
        track("change_quantity", {
          item_id: id,
          direction: n > quantity(quantities[id]) ? "more" : "less",
        });
        store(ids, { ...quantities, [id]: n });
      }
    }
    return { ids, quantities, toggle, add, change };
  }, [ids, quantities]);
  return <Favorites.Provider value={value}>{children}</Favorites.Provider>;
}
const flags = { cn: "🇨🇳", jp: "🇯🇵", gb: "🇬🇧", us: "🇺🇸", de: "🇩🇪", au: "🇦🇺" };
export function Flag({ code }: { code: Market }) {
  return (
    <span className="flag" aria-hidden="true">
      {flags[code]}
    </span>
  );
}
function MoreLinks({ links, active }: { links: string[][]; active: string }) {
  const { t } = useLocale();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && !menu.current.contains(event.target as Node))
        menu.current.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  return (
    <details
      className="more-nav"
      ref={menu}
      onBlur={(e) => {
        if (
          e.relatedTarget &&
          !e.currentTarget.contains(e.relatedTarget as Node)
        )
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !e.currentTarget.open) return;
        e.currentTarget.open = false;
        e.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary data-active={links.some(([path]) => path === active)}>
        {t("moreNav")} <Icon name="down" size={15} />
      </summary>
      <div>
        {links.map(([path, name]) => (
          <Link href={path} key={path} prefetch={false}>
            <a
              aria-current={active === path ? "page" : undefined}
              onClick={() => {
                if (menu.current) menu.current.open = false;
              }}
            >
              {name}
            </a>
          </Link>
        ))}
      </div>
    </details>
  );
}
export function Header({
  market,
  marketPicker,
  share,
  query,
  search,
}: {
  market?: Market;
  marketPicker?: ReactNode;
  share?: { path: string; title: string };
  query?: string;
  search?: (q: string) => void;
}) {
  const { ids } = useContext(Favorites);
  const router = useRouter();
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const { locale, t } = useLocale();
  const guide =
    router.pathname === "/cn" || router.pathname.startsWith("/rooms/");
  const preferred = useMarket();
  const region = guide ? "cn" : market || preferred;
  const valuePath = rankPath(region, "value");
  const popularPath = rankPath(region, "popular");
  const ideasPath = ideaPath(region);
  const orderedPath = (order: string) =>
    region === "cn"
      ? "/?order=" + order + "&market=cn"
      : "/" + region + "?order=" + order;
  const dropPath = orderedPath("drops");
  const recentPath = orderedPath("recent");
  const furniture = furniturePath(region);
  const nav = [
    ["/", t("discover")],
    [furniture, t("furnitureNav")],
    [popularPath, t("popular")],
  ];
  const more = [
    [valuePath, t("value")],
    ["/room-studio", t("roomStudio")],
    ["/ikea-ar", t("arFinder")],
    [ideasPath, t("ideas")],
    [recentPath, t("recent")],
    [dropPath, t("drops")],
  ];
  const active = router.pathname.startsWith("/furniture/")
    ? furniture
    : router.pathname.startsWith("/rankings/")
    ? router.query.kind === "popular"
      ? popularPath
      : valuePath
    : router.pathname.startsWith("/alternatives/")
    ? valuePath
    : router.pathname.startsWith("/ideas/")
    ? ideasPath
    : router.pathname.startsWith("/ikea-ar")
    ? "/ikea-ar"
    : router.pathname === "/saved" || router.pathname === "/room-studio"
    ? router.pathname
    : market && router.query.order === "drops"
    ? dropPath
    : market && router.query.order === "recent"
    ? recentPath
    : market && !router.pathname.startsWith("/product/")
    ? "/"
    : router.pathname;
  return (
    <header className="world-header">
      <div className="world-wrap top-line">
        <Link href="/" prefetch={false}>
          <a className="wordmark">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brandIcon} alt="" width="34" height="34" />
            FurniRadar
          </a>
        </Link>
        <nav aria-label={t("nav")}>
          {nav.map(([path, name]) => (
            <Link href={path} key={path} prefetch={false}>
              <a
                aria-label={name}
                aria-current={active === path ? "page" : undefined}
              >
                {name}
              </a>
            </Link>
          ))}
          <MoreLinks links={more} active={active} />
        </nav>
        <form
          role="search"
          className="search-box"
          onSubmit={(e) => {
            e.preventDefault();
            if (search) {
              if (document.activeElement === field.current)
                field.current?.blur();
              else field.current?.focus();
              return;
            }
            router.push({
              pathname: "/",
              query: localQuery({ market: region, q: text.trim() }),
            });
          }}
        >
          <button aria-label={t("search")} type="submit">
            <Icon name="search" />
          </button>
          <input
            ref={field}
            type="search"
            enterKeyHint="search"
            aria-label={guide ? "搜索中国站商品" : t("placeholder")}
            value={query ?? text}
            placeholder={guide ? "搜索本页商品、系列或货号" : t("placeholder")}
            onChange={(e) => (search || setText)(e.target.value)}
          />
          {(query ?? text) && (
            <button
              type="button"
              aria-label={t("clearSearch")}
              onClick={() => {
                (search || setText)("");
                field.current?.focus();
              }}
            >
              <Icon name="close" size={17} />
            </button>
          )}
        </form>
        {marketPicker}
        <label className="locale-picker" title={t("language")}>
          <Icon name="globe" size={17} />
          <span>{locales[locale].short}</span>
          <select
            aria-label={t("language")}
            value={locale}
            onChange={(e) => {
              track("select_language", { language: e.target.value });
              router.push(guide ? "/" : router.asPath, undefined, {
                locale: e.target.value,
              });
            }}
          >
            {languages.map((l) => (
              <option lang={l} key={l} value={l}>
                {locales[l].name}
              </option>
            ))}
          </select>
        </label>
        {share && (
          <ShareButton
            kind="collection"
            market={region}
            navigation
            {...share}
          />
        )}
        <Link href="/saved" prefetch={false}>
          <a
            className="saved-link"
            aria-label={t("saved") + " " + ids.length}
            aria-current={active === "/saved" ? "page" : undefined}
          >
            <Icon name="heart" size={22} />
            <span>{t("saved")}</span>
            {ids.length > 0 && <b>{ids.length}</b>}
          </a>
        </Link>
      </div>
    </header>
  );
}

export function Footer({ meta, market }: { meta: Meta; market?: Market }) {
  const { t, label, locale, budgetName } = useLocale();
  const { asPath } = useRouter();
  const preferred = useMarket();
  const region = market || preferred;
  return (
    <footer className="world-wrap world-footer" id="categories">
      {market && (
        <nav aria-label={t("ideas")}>
          <strong>{t("ideas")}</strong>
          {scenes.map((scene) => (
            <Link key={scene} href={ideaPath(market, scene)} prefetch={false}>
              {t(scene)}
            </Link>
          ))}
        </nav>
      )}
      {market && (
        <nav aria-label={t("budgetNav")}>
          <strong>{t("budgetNav")}</strong>
          {collections
            .filter((b) => b.market === market)
            .map((b) => (
              <Link key={b.slug} href={b.path} prefetch={false}>
                {budgetName(b)}
              </Link>
            ))}
        </nav>
      )}
      <nav aria-label={t("rankLocal")}>
        <strong>{t("rankLocal")}</strong>
        <Link href={furniturePath(region)} prefetch={false}>
          {t("furnitureNav")}
        </Link>
        <Link href={rankPath(region, "value")} prefetch={false}>
          {t("value")}
        </Link>
        <Link href={rankPath(region, "popular")} prefetch={false}>
          {t("popular")}
        </Link>
        <Link href={"/alternatives/" + region} prefetch={false}>
          {t("compareLocal")}
        </Link>
        <Link href="/room-studio" prefetch={false}>
          {t("roomStudio")}
        </Link>
        <Link href="/ikea-ar" prefetch={false}>
          {t("arFinder")}
        </Link>
        <Link href={catalogPath(region)} prefetch={false}>
          <a>
            {t(region)} · {t("arFinder")}
          </a>
        </Link>
        <Link href="/compare" prefetch={false}>
          {t("compare")}
        </Link>
      </nav>
      <nav aria-label={t("market")}>
        <strong>{t("market")}</strong>
        {marketKeys.map((key) => (
          <Link key={key} href={marketLink(key)} prefetch={false}>
            <a aria-current={market === key ? "page" : undefined}>{t(key)}</a>
          </Link>
        ))}
      </nav>
      <nav aria-label={t("directory")}>
        <strong>{t("directory")}</strong>
        {departmentKeys.map((key) => (
          <Link key={key} href={"/category/" + key} prefetch={false}>
            {label(departments[key])}
          </Link>
        ))}
      </nav>
      <nav className="languages" aria-label={t("language")}>
        {languages.map((l) => (
          <Link
            key={l}
            href={asPath.split("#ar")[0]}
            locale={l}
            prefetch={false}
          >
            <a
              lang={l}
              hrefLang={l}
              aria-current={locale === l ? "page" : undefined}
            >
              {locales[l].name}
            </a>
          </Link>
        ))}
      </nav>
      <p>
        {t("snapshot")} · {market ? marketDates(market, meta) : meta.date} ·{" "}
        <a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html">
          {t("rates")} {meta.rateDate}
        </a>
      </p>
      <p>
        {t("disclaimer")}{" "}
        <a href="https://github.com/Mayandev/ikea-low-price">GitHub</a>
      </p>
    </footer>
  );
}
export function Seo({
  title,
  description,
  path,
  image,
  imageAlt = title,
  preview,
  schema,
}: {
  title: string;
  description: string;
  path: string;
  image?: string;
  imageAlt?: string;
  preview?: { path: string; lead: string; image?: string };
  schema: object;
}) {
  const { locale } = useLocale();
  const url = pageUrl(locale, path);
  const previewUrl = preview ? pageUrl(locale, preview.path) : url;
  const caption = preview ? preview.lead + " · " + description : description;
  const picture =
    preview?.image || (image ? socialPhoto(image) : socialCard(path, locale));
  const branded = picture.startsWith(siteUrl + "/social/");
  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      {path !== "/saved" &&
        [...languages, "x-default" as const].map((l) => (
          <link
            rel="alternate"
            key={l}
            hrefLang={l}
            href={pageUrl(l === "x-default" ? "zh-CN" : l, path)}
          />
        ))}
      <meta property="og:locale" content={locales[locale].og} />
      {path === "/saved" && <meta name="robots" content="noindex,follow" />}
      <meta property="og:url" content={previewUrl} />
      <meta property="og:site_name" content="FurniRadar" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={caption} />
      <meta property="og:image" content={picture} />
      <meta property="og:image:secure_url" content={picture} />
      {branded && <meta property="og:image:type" content="image/jpeg" />}
      {branded && <meta property="og:image:width" content="1200" />}
      {branded && <meta property="og:image:height" content="630" />}
      <meta property="og:image:alt" content={imageAlt} />
      <meta
        property="og:type"
        content={path.startsWith("/product/") ? "product" : "website"}
      />
      <meta
        name="twitter:card"
        content={branded ? "summary_large_image" : "summary"}
      />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={caption} />
      <meta name="twitter:image:alt" content={imageAlt} />
      <meta name="twitter:image" content={picture} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            ...schema,
          }).replace(/</g, "\\u003c"),
        }}
      />
    </Head>
  );
}
function SaveButton({
  product,
  offer,
  meta,
}: {
  product: Product;
  offer: Offer;
  meta: Meta;
}) {
  const { ids, toggle } = useContext(Favorites);
  const active = ids.includes(product.id);
  const { t } = useLocale();
  const action = t(active ? "remove" : "save") + " " + product.name;
  return (
    <button
      className="save"
      type="button"
      title={action}
      aria-label={action}
      aria-pressed={active}
      onClick={() => {
        if (!active) {
          rememberPrices([product], offer.key, meta);
          itemEvent("add_to_wishlist", product, offer, { method: "heart" });
        }
        toggle(product.id);
      }}
    >
      <Icon name="heart" filled={active} size={19} />
    </button>
  );
}
function ProductPhoto({
  product,
  priority = false,
  swatch = false,
  detail = false,
}: {
  product: Product;
  priority?: boolean;
  swatch?: boolean;
  detail?: boolean;
}) {
  const { productLabel, t } = useLocale();
  const image = useRef<HTMLImageElement>(null);
  const near = useNearPhoto(image, swatch);
  const [errors, setErrors] = useState<string[]>([]);
  const preview =
    product.render && "/studio/pieces/" + product.render + ".webp";
  const variant = !detail ? thumbnailFor(product.image, product.id) : undefined;
  const tiny =
    !detail && product.render && "/thumb/pieces/" + product.render + ".webp";
  const src = [variant, product.image, tiny, preview].find(
    (url) => url && !errors.includes(url)
  );
  // The native error event can fire before hydration on a slow connection.
  useEffect(() => {
    const current = image.current;
    if (near && src && current?.complete && current.naturalWidth === 0)
      setErrors((previous) => previous.concat(src));
  }, [src, near]);
  if (!src) return <span className="no-image">{product.name}</span>;
  const illustration = src === preview || src === tiny;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={image}
      key={src}
      width="500"
      height="500"
      alt={
        product.name +
        " " +
        productLabel(product) +
        (illustration ? " · " + t("furnitureRender") : "")
      }
      title={illustration ? t("furnitureRender") : undefined}
      loading={priority ? "eager" : "lazy"}
      {...(detail ? { fetchpriority: "high" } : {})}
      decoding="async"
      src={near ? src : undefined}
      style={near ? undefined : { visibility: "hidden" }}
      onError={() => setErrors((previous) => previous.concat(src))}
    />
  );
}
function ProductTile({
  product: p,
  meta,
  section = "all",
  priority = false,
  compact = false,
  furniture,
  space,
  added,
  description,
}: {
  compact?: boolean;
  furniture?: { preview: boolean; variant?: string };
  space?: Space;
  description?: string;
  added?: string;
  product: Product;
  meta: Meta;
  section?: Section;
  priority?: boolean;
}) {
  const { t, productLabel, unit, money, reference, locale, terms } =
    useLocale();
  const offer = current(p, section);

  const count = p.offers.length;
  const regional = isMarket(section);
  const estimate = !regional && reference(offer, meta);
  const china = locale === "zh-CN" && offer.key === "cn";
  const href = productHref(p.id, regional ? section : undefined, space);
  const name = china ? p.cnName || p.name : p.name;
  const kind = description || (china ? p.cnDescription : productLabel(p));
  // Keep long dimension strings together on the small discovery cards.
  const caption = compact && china ? kind?.replace(/(\d) 厘米/g, "$1cm") : kind;
  const history = regional && offer.history;
  const badge = offer.lower
    ? (["furnitureLower", "furnitureShortLower"] as const)
    : offer.bestseller
    ? (["furnitureHot", "furnitureShortHot"] as const)
    : offer.fresh
    ? (["furnitureFresh", "furnitureShortNew"] as const)
    : offer.lowPrice
    ? (["furnitureLow", "furnitureShortLow"] as const)
    : undefined;
  return (
    <article className="product-card">
      <Link href={href} prefetch={false}>
        <a
          onClick={() =>
            itemEvent("select_item", p, offer, {
              item_list_id: furniture ? "furniture" : "grid",
            })
          }
        >
          <div className="photo">
            <Photo product={p} priority={priority} />
            {furniture && (
              <div className="furniture-badges">
                {furniture.preview && (
                  <span className="badge-3d">
                    <Icon name="cube" size={14} />
                    3D
                  </span>
                )}
                {badge && <span title={t(badge[0])}>{t(badge[1])}</span>}
              </div>
            )}
            {furniture?.variant && (
              <span className="variant-number" aria-live="polite">
                {furniture.variant}
              </span>
            )}
            {added && (
              <time className="added-badge" dateTime={added}>
                {t("addedOn", added)}
              </time>
            )}
            {!regional && (
              <span className="flag-label">
                <Flag code={offer.key} />
                {t(offer.key)}
              </span>
            )}
          </div>
          <div className="product-title">
            <h3>{name}</h3>
            {!regional && count > 1 && (
              <span>
                <Icon name="compare" size={14} />
                {t("countries", count)}
              </span>
            )}
          </div>
          <p
            className="product-kind"
            data-fit={space ? true : undefined}
            title={compact && !space ? kind : undefined}
          >
            {space && p.size ? (
              <TileFit
                product={p}
                size={p.size}
                space={space}
                chinese={china}
              />
            ) : (
              caption
            )}
            {offer.unit && " · " + unit(offer.unit)}
          </p>
          <div className="tile-price">
            {!regional &&
              count > 1 &&
              (locale === "en" || locale === "de-DE") && (
                <small>{t("from")}</small>
              )}
            <PriceTag offer={offer} value={money(offer)} />
            {terms(offer) && <small>{terms(offer)}</small>}
            {regional && offer.drop && (
              <span className="reduction">
                −
                {Number(
                  (100 * (1 - offer.price / offer.drop.previous)).toFixed(1)
                )}
                % · <s>{money({ ...offer, price: offer.drop.previous })}</s>
                <small>{t("since", offer.drop.since)}</small>
              </span>
            )}
            {estimate && <span>{estimate}</span>}
            {!regional &&
              count > 1 &&
              (locale === "zh-CN" || locale === "ja") && (
                <small>{t("from")}</small>
              )}
          </div>
          {!compact && history && (
            <div className="tile-links">
              <span>
                <Icon name="trend" size={15} />
                {t("history")}
              </span>
            </div>
          )}
        </a>
      </Link>
      {compact && history && (
        <div className="tile-history">
          <Link href={href + "#price-history"} prefetch={false}>
            <a
              title={t("history")}
              aria-label={name + " · " + t("history")}
              onClick={() =>
                itemEvent("select_item", p, offer, {
                  item_list_id: furniture ? "furniture" : "grid",
                  placement: "history",
                })
              }
            >
              <Icon name="trend" size={17} />
            </a>
          </Link>
        </div>
      )}
      <Save product={p} offer={offer} meta={meta} />
    </article>
  );
}

export const Save = memo(SaveButton);
export const Photo = memo(ProductPhoto);
export const Tile = memo(ProductTile);
