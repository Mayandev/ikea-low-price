import PriceTag from "@/components/PriceTag";
import { event as track } from "@/utils/ga";
import { useLocale } from "@/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { siteUrl } from "@/const";
import { Detail, markets, formatId, departmentPath } from "@/world";
import { Icon } from "./Icon";
import { Flag, Footer, Header, Photo, Save, Seo, Tile } from "./Shell";

export default function Details(props: Detail) {
  return <ProductPage key={props.product.id} {...props} />;
}
function ProductPage({ product: p, meta, sources, related }: Detail) {
  const [selected, setSelected] = useState(0);
  const active = sources[selected];
  useEffect(() => {
    track("view_item", {
      items: [{ item_id: p.id, item_name: p.name }],
      market_count: p.offers.length,
    });
  }, [p.id, p.name, p.offers.length]);
  const path = "/product/" + p.id;
  const {
    t,
    label: translate,
    productLabel,
    unit,
    join,
    money,
    reference,
  } = useLocale();
  const label = p.name + " " + productLabel(p);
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
              {t("item")} {formatId(p.id)} · {t("checked", meta.date)}
            </p>
            <h2>{p.offers.length > 1 ? t("sameItem") : t("price")}</h2>
            <div className="offer-list">
              {sources.map((source, i) => (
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
                    <small lang={source.key === "de" ? "de" : "en"}>
                      {source.description}
                    </small>
                  </span>
                  <span>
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
            <div className="history-title">
              <h2>
                <Icon name="clock" size={18} />
                {t("history")}
              </h2>
              <select
                aria-label={t("historyMarket")}
                value={selected}
                onChange={(e) => setSelected(Number(e.target.value))}
              >
                {sources.map(({ key }, i) => (
                  <option key={key} value={i}>
                    {t(key)} · {markets[key].currency}
                  </option>
                ))}
              </select>
            </div>
            <div className="history">
              {active.history
                .slice()
                .reverse()
                .map(([date, price]) => (
                  <div key={date}>
                    <span>{date}</span>
                    <PriceTag value={money({ ...p.offers[selected], price })} />
                  </div>
                ))}
            </div>
            {active.history.length === 1 && (
              <p className="fineprint">{t("once")}</p>
            )}
          </section>
        </div>
        <h2 className="related">{t("related", translate(p.category))}</h2>
        <div className="product-grid">
          {related.map((product) => (
            <Tile key={product.id} product={product} meta={meta} />
          ))}
        </div>
      </main>
      <Footer meta={meta} />
    </div>
  );
}
