import PriceTag from "@/components/PriceTag";
import { event as track } from "@/utils/ga";
import { useLocale } from "@/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { siteUrl } from "@/const";
import {
  inSection,
  Detail,
  marketDate,
  markets,
  formatId,
  departmentPath,
} from "@/world";
import { useMarket } from "./useMarket";
import Alternatives from "./Alternatives";
import PriceHistory from "./PriceHistory";
import { Icon } from "./Icon";
import { Flag, Footer, Header, Photo, Save, Seo, Tile } from "./Shell";

export default function Details(props: Detail) {
  return <ProductPage key={props.product.id} {...props} />;
}
function ProductPage({ product: p, meta, sources, related }: Detail) {
  const market = useMarket();
  const [choice, setChoice] = useState<number>();
  const selected =
    choice ??
    Math.max(
      0,
      sources.findIndex((s) => s.key === market)
    );
  const active = sources[selected];
  const more = related
    .filter(
      (item) =>
        inSection(item, active.key) &&
        !active.alternatives.some((a) => a.product.id === item.id)
    )
    .slice(0, 4);
  useEffect(() => {
    track("view_item", {
      items: [{ item_id: p.id, item_name: p.name }],
      market_count: p.offers.length,
    });
  }, [p.id, p.name, p.offers.length]);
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
  const label =
    (locale === "zh-CN" && p.cnName ? p.cnName : p.name) +
    " " +
    productLabel(p);
  const description = t(
    "productDescription",
    label,
    formatId(p.id),
    join(sources.map((s) => t(s.key)))
  );
  const schema = {
    "@type": "Product",
    name: label,
    sku: p.id,
    brand: { "@type": "Brand", name: "IKEA" },
    description,
    image: p.image.startsWith("/") ? siteUrl + p.image : p.image,
    offers: sources.map((s, i) => ({
      "@type": "Offer",
      url: s.url,
      price: p.offers[i].price,
      priceCurrency: markets[s.key].currency,
      seller: { "@type": "Organization", name: "IKEA " + t(s.key) },
    })),
  };
  return (
    <div className="world">
      <Seo
        title={t("productTitle", label, formatId(p.id))}
        path={path}
        image={p.image}
        description={description}
        schema={schema}
      />
      <Header />
      <main className="world-wrap">
        <nav className="crumbs">
          <Link href="/">{t("discover")}</Link>
          <Icon name="right" size={14} />
          <Link href={departmentPath(p.category)}>{translate(p.category)}</Link>
          <Icon name="right" size={14} />
          {p.name}
        </nav>
        <div className="detail-layout">
          <div className="detail-art">
            <div className="photo">
              <Photo product={p} priority />
            </div>
            <Save product={p} />
          </div>
          <section>
            <h1>{label}</h1>
            <p className="sku">
              {t("item")} {formatId(p.id)}
            </p>
            <h2>{p.offers.length > 1 ? t("sameItem") : t("price")}</h2>
            <div className="offer-list">
              {sources
                .map((source, i) => ({ source, i }))
                .sort(
                  (a, b) =>
                    Number(b.source.key === market) -
                    Number(a.source.key === market)
                )
                .map(({ source, i }) => (
                  <a
                    key={source.key}
                    href={source.url}
                    onClick={() =>
                      track("ikea_offer_click", {
                        item_id: p.id,
                        market: source.key,
                        currency: markets[source.key].currency,
                        price: p.offers[i].price,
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
                          source.key === "de"
                            ? "de"
                            : source.key === "cn"
                            ? "zh-CN"
                            : "en"
                        }
                      >
                        {source.description}
                      </small>
                      <small>
                        {t("checked", marketDate(source.key, meta))}
                      </small>
                    </span>
                    <span>
                      {terms(p.offers[i]) && (
                        <small>
                          {terms(p.offers[i])} ·{" "}
                          {t("until", p.offers[i].expires!)}
                        </small>
                      )}
                      <PriceTag value={money(p.offers[i])} />
                      {p.offers[i].unit && (
                        <small>/ {unit(p.offers[i].unit)}</small>
                      )}
                      <small>{reference(p.offers[i], meta)}</small>
                    </span>
                    <Icon name="out" size={18} />
                  </a>
                ))}
            </div>
            <p className="fineprint">{t("note")}</p>
            {!!active.alternatives.length && (
              <a className="alt-jump" href="#lower-prices">
                <Icon name="down" size={16} />
                {t("lookForLess")} · {t(active.key)}
              </a>
            )}
            <div className="history-title" id="price-history">
              <h2>
                <Icon name="clock" size={18} />
                {t("history")}
              </h2>
              <select
                aria-label={t("historyMarket")}
                value={selected}
                onChange={(e) => setChoice(Number(e.target.value))}
              >
                {sources.map(({ key }, i) => (
                  <option key={key} value={i}>
                    {t(key)} · {markets[key].currency}
                  </option>
                ))}
              </select>
            </div>
            <PriceHistory
              key={active.key}
              rows={active.history}
              offer={p.offers[selected]}
            />
          </section>
        </div>
        <Alternatives product={p} source={active} />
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
