import { productLead } from "../../../cloudflare/previewFields";
import ShareButton from "./ShareButton";
import { readLocal } from "@/localFilters";
import ArButton from "./ArButton";
import { canPreview, placementNote } from "@/ar";
import { axes, productHref, readSpace } from "@/fit";
import { ProductFit } from "./SpaceFit";
import PriceTag, { priceTicket } from "@/components/PriceTag";
import { event as track, itemEvent, pageview } from "@/utils/ga";
import { useLocale } from "@/i18n";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useRouter } from "next/router";
import { siteUrl } from "@/const";
import {
  current,
  isMarket,
  inSection,
  Detail,
  Offer,
  offerDate,
  markets,
  articleNumber,
  formatId,
  furniturePath,
  departmentPath,
} from "@/world";
import PriceWatch from "./PriceWatch";
import { useMarket, preferred } from "./useMarket";
import Alternatives from "./Alternatives";
import PriceHistory from "./PriceHistory";
import { Icon } from "./Icon";
import { Flag, Footer, Header, Photo, Save, Seo, Tile } from "./Shell";

function centimeters(value: number) {
  return { "@type": "QuantitativeValue", value, unitCode: "CMT" };
}

export default function Details(props: Detail) {
  return <ProductPage key={props.product.id} {...props} />;
}
function ProductPage({
  product: p,
  meta,
  sources,
  related,
  socialImage,
}: Detail) {
  const market = useMarket();
  const router = useRouter();
  const selected = Math.max(
    0,
    sources.findIndex((s) => s.key === market)
  );
  const active = sources[selected];
  const offer = p.offers[selected];
  const more = related
    .filter(
      (item) =>
        inSection(item, active.key) &&
        !active.alternatives.some((a) => a.product.id === item.id)
    )
    .slice(0, 4);
  const path = "/product/" + p.id;
  const {
    t,
    terms,
    locale,
    label: translate,
    productLabel,
    unit,
    join,
    money,
    reference,
  } = useLocale();
  // Resolve the landing market before Next has hydrated the query and preference.
  // Changing the price selector is an interaction, not another product view.
  const viewedLocale = useRef<string>();
  useEffect(() => {
    if (viewedLocale.current === locale) return;
    viewedLocale.current = locale;
    const requested = new URLSearchParams(window.location.search).get("market");
    const entry = current(
      p,
      isMarket(requested) ? requested : preferred(locale)
    );
    pageview();
    itemEvent("view_item", p, entry, {
      market_count: p.offers.length,
    });
  }, [p, locale]);
  const label =
    (locale === "zh-CN" && p.cnName ? p.cnName : p.name) +
    " " +
    productLabel(p);
  const sku = formatId(p.id);
  const regions = join(sources.map((s) => t(s.key)));
  const preview = canPreview(p);
  const placement = placementNote(p);
  const regular = p.offers.every((o) => !!o.family);
  const arNote = t("productArModel");
  const { size } = p;
  const description = size
    ? t(
        "productArDescription",
        label,
        sku,
        regions,
        axes.map((axis) => size[axis].toLocaleString(locale)).join(" × ") +
          " cm",
        preview ? arNote : t("productFitNote")
      )
    : t("productDescription", label, sku, regions);
  const schema = {
    "@type": "Product",
    name: label,
    sku: articleNumber(p.id),
    brand: { "@type": "Brand", name: "IKEA" },
    description,
    ...(size && {
      width: centimeters(size.w),
      depth: centimeters(size.d),
      height: centimeters(size.h),
    }),
    image: p.image.startsWith("/") ? siteUrl + p.image : p.image,
    offers: sources.map((s, i) => ({
      "@type": "Offer",
      url: s.url,
      price: p.offers[i].price,
      priceCurrency: markets[s.key].currency,
      seller: { "@type": "Organization", name: "IKEA " + t(s.key) },
    })),
  };
  function quoteLabel(price: Offer) {
    const ticket = priceTicket(price);
    if (ticket === "sale") return terms(price) || t("furnitureLower");
    return ticket === "low" ? t("furnitureLow") : "";
  }
  function offerRow(i: number) {
    const source = sources[i];
    const price = p.offers[i];
    const label = quoteLabel(price);
    const primary = selected === i;
    return (
      <a
        key={source.key}
        className={primary ? "main-offer" : undefined}
        href={source.url}
        onClick={() =>
          itemEvent("ikea_offer_click", p, price, {
            placement: primary ? "primary" : "comparison",
          })
        }
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>
          <b>
            <Flag code={source.key} />
            {t(source.key)}
          </b>
          <small
            lang={
              source.key === "de" ? "de" : source.key === "cn" ? "zh-CN" : "en"
            }
          >
            {source.description}
          </small>
          <small>{t("checked", offerDate(price, meta))}</small>
        </span>
        <span>
          {label && (
            <small>
              {label}
              {price.expires && " · " + t("until", price.expires)}
            </small>
          )}
          <PriceTag offer={price} value={money(price)} />
          {price.unit && <small>/ {unit(price.unit)}</small>}
          <small>{reference(price, meta)}</small>
        </span>
        {primary ? (
          <strong className="offer-cta">
            {t("ikeaLink")} <Icon name="out" size={16} />
          </strong>
        ) : (
          <Icon name="out" size={18} />
        )}
      </a>
    );
  }
  return (
    <div className="world">
      <Seo
        title={t(
          regular
            ? preview
              ? "furnitureAR"
              : size
              ? "furnitureSize"
              : "furnitureProduct"
            : preview
            ? "productArTitle"
            : "productTitle",
          label,
          sku
        )}
        path={path}
        preview={
          router.query.market === active.key
            ? {
                path: path + "?market=" + active.key,
                lead: productLead(locale, active.key, offer),
              }
            : undefined
        }
        image={socialImage || p.image}
        imageAlt={label + " · " + sku}
        description={description}
        schema={schema}
      />
      <Header market={active.key} />
      <main className="world-wrap">
        <nav className="crumbs">
          <Link href="/" prefetch={false}>
            {t("discover")}
          </Link>
          <Icon name="right" size={14} />
          {offer.family ? (
            <Link
              href={furniturePath(active.key) + "?kind=" + offer.family}
              prefetch={false}
            >
              {t("furnitureNav") + " · " + productLabel(p)}
            </Link>
          ) : (
            <Link href={departmentPath(p.category)} prefetch={false}>
              {translate(p.category)}
            </Link>
          )}
          <Icon name="right" size={14} />
          {p.name}
        </nav>
        <div className="detail-layout">
          <div className="detail-art" data-preview={preview}>
            <div className="photo">
              <Photo product={p} priority detail />
            </div>
            <Save product={p} offer={offer} meta={meta} />
            {preview && (
              <div className="detail-preview">
                <ArButton products={[p]} market={active.key} />
                {active.studio && (
                  <Link prefetch={false} href={active.studio}>
                    <a
                      className="ar-trigger studio-start"
                      onClick={() =>
                        track("plan_with_item", {
                          market: active.key,
                          item_id: p.id,
                        })
                      }
                    >
                      <Icon name="layers" size={18} />
                      {t("studioStart")}
                    </a>
                  </Link>
                )}
              </div>
            )}
          </div>
          <section>
            <h1>{label}</h1>
            <div className="sku">
              <span>
                {t("item")} {sku}
              </span>
              <ShareButton
                kind="product"
                market={active.key}
                path={path + "?market=" + active.key}
                title={[
                  label,
                  t(active.key),
                  money(offer),
                  offer.unit && unit(offer.unit),
                  quoteLabel(offer),
                  offer.expires,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                image={socialImage || p.image}
              />
            </div>
            <div className="offer-heading">
              <h2>{t("price")}</h2>
              {sources.length > 1 && (
                <label className="offer-market">
                  <span aria-hidden="true">
                    {t(active.key)} · {markets[active.key].currency}
                  </span>
                  <Icon name="down" size={16} />
                  <select
                    aria-label={t("historyMarket")}
                    value={active.key}
                    onChange={(e) => {
                      const key = e.target.value;
                      if (!isMarket(key)) return;
                      track("select_price_market", {
                        market: key,
                        item_id: p.id,
                      });
                      router.replace(
                        productHref(
                          p.id,
                          key,
                          readSpace(readLocal(router.query))
                        ),
                        undefined,
                        { shallow: true, scroll: false }
                      );
                    }}
                  >
                    {sources.map(({ key }) => (
                      <option key={key} value={key}>
                        {t(key)} · {markets[key].currency}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {active.key !== market && (
              <p className="fineprint">
                {t("outsideMarket", t(market), t(active.key))}
              </p>
            )}
            <div className="offer-list">{offerRow(selected)}</div>
            {!!active.alternatives.length && (
              <a className="alt-jump" href="#lower-prices">
                <Icon name="down" size={16} />
                {t("lookForLess")} · {t(active.key)}
              </a>
            )}
            {sources.length > 1 && (
              <div className="offer-list">
                <details
                  key={"others-" + active.key}
                  className="other-offers"
                  onToggle={(e) => {
                    if (e.currentTarget.open)
                      track("compare_prices", {
                        item_id: p.id,
                        market: active.key,
                        market_count: sources.length,
                      });
                  }}
                >
                  <summary>
                    <Icon name="globe" size={17} />
                    {t("otherOffers")} ({sources.length - 1})
                    <Icon name="down" size={16} />
                  </summary>
                  {sources.map((s, i) => i !== selected && offerRow(i))}
                  <p className="fineprint">{t("note")}</p>
                </details>
              </div>
            )}
            {size && <ProductFit size={size} market={active.key} />}
            {preview && (
              <p className="fineprint" data-ar-preview="model">
                {arNote} {placement && t(placement)}{" "}
                <Link href="/ikea-ar" prefetch={false}>
                  <a className="font-semibold text-ikea-blue hover:underline">
                    {t("productArBrowse")}
                  </a>
                </Link>
              </p>
            )}
            <PriceWatch
              key={"watch-" + active.key}
              product={p}
              offer={offer}
              meta={meta}
            />
            <div className="history-title" id="price-history">
              <h2>
                <Icon name="clock" size={18} />
                {t("history")}
              </h2>
            </div>
            <PriceHistory
              key={"history-" + active.key}
              summary={active.history}
              offer={p.offers[selected]}
            />
          </section>
        </div>
        <Alternatives product={p} source={active} meta={meta} />
        {!!more.length && (
          <>
            <h2 className="related">{t("related", translate(p.category))}</h2>
            <div className="product-grid">
              {more.map((product) => (
                <Tile
                  section={active.key}
                  key={product.id}
                  product={product}
                  meta={meta}
                />
              ))}
            </div>
          </>
        )}
      </main>
      <Footer meta={meta} market={active.key} />
    </div>
  );
}
