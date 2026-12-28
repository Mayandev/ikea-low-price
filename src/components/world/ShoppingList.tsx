import Link from "next/link";
import { useContext } from "react";
import { useLocale } from "@/i18n";
import { current, Market, Product, markets, Meta, marketDate } from "@/world";
import PriceTag from "@/components/PriceTag";
import { quantity, quote } from "@/shopping";
import { Favorites, Photo } from "./Shell";
import { Icon } from "./Icon";
import MarketPicker from "./MarketPicker";

type Props = { market: Market; products: Product[] };

export function ListSummary({
  market,
  products,
  meta,
  select,
}: Props & { meta: Meta; select: (key: Market) => void }) {
  const { ids, quantities, toggle } = useContext(Favorites);
  const { t, money } = useLocale();
  const { local, unavailable, units, total } = quote(
    products,
    market,
    quantities
  );
  const missing = ids.filter((id) => !products.some((p) => p.id === id));
  const excluded = unavailable.length + missing.length;
  return (
    <>
      <section className="list-summary">
        <div>
          <MarketPicker market={market} onChange={select} />
          <span>
            {markets[market].currency} ·{" "}
            {t("checked", marketDate(market, meta))}
          </span>
          <p>{t("estimate")}</p>
        </div>
        <div className="list-total" aria-live="polite" aria-atomic="true">
          <div>
            <b>{t("total")}</b>
            <small>{t("units", local.length, units)}</small>
          </div>
          {units ? (
            <PriceTag value={money({ key: market, price: total })} />
          ) : (
            <strong>{t("noPrice")}</strong>
          )}
        </div>
      </section>
      {excluded > 0 && (
        <details className="unpriced" open={!local.length}>
          <summary>{t("unavailable", excluded)}</summary>
          {unavailable.map((p) => (
            <div key={p.id}>
              <Link href={"/product/" + p.id}>
                <a>
                  {p.name} · {p.id}
                </a>
              </Link>
              <span>
                {p.offers.map((o) => (
                  <button key={o.key} onClick={() => select(o.key)}>
                    {t(o.key)} →
                  </button>
                ))}
              </span>
              <button
                aria-label={t("remove") + " " + p.name}
                onClick={() => toggle(p.id)}
              >
                <Icon name="close" />
              </button>
            </div>
          ))}
          {missing.map((id) => (
            <div key={id}>
              <span>
                {t("item")} {id}
              </span>
              <button
                aria-label={t("remove") + " " + id}
                onClick={() => toggle(id)}
              >
                <Icon name="close" />
              </button>
            </div>
          ))}
        </details>
      )}
    </>
  );
}

export function ListRows({ market, products }: Props) {
  const { toggle, quantities, change } = useContext(Favorites);
  const { t, locale, money, productLabel, terms, unit } = useLocale();
  return (
    <ul className="shopping-list">
      {products.map((p, i) => {
        const offer = current(p, market);
        const n = quantity(quantities[p.id]);
        const cn = locale === "zh-CN" && market === "cn";
        const name = cn ? p.cnName : p.name;
        return (
          <li key={p.id}>
            <Link
              href={"/product/" + p.id + "?market=" + market}
              prefetch={false}
            >
              <a>
                <div className="photo">
                  <Photo product={p} priority={i < 4} />
                </div>
                <div>
                  <h3>{name}</h3>
                  <p>{cn ? p.cnDescription : productLabel(p)}</p>
                  <small>
                    {money(offer)}
                    {offer.unit && " / " + unit(offer.unit)} {terms(offer)}
                  </small>
                </div>
              </a>
            </Link>
            <div className="quantity">
              <button
                disabled={n === 1}
                aria-label={t("less") + " " + name}
                onClick={() => change(p.id, n - 1)}
              >
                −
              </button>
              <span>{n}</span>
              <button
                disabled={n === 99}
                aria-label={t("plus") + " " + name}
                onClick={() => change(p.id, n + 1)}
              >
                +
              </button>
            </div>
            <PriceTag
              value={money({
                key: market,
                price: (Math.round(offer.price * 100) * n) / 100,
              })}
            />
            <button
              className="remove-line"
              onClick={() => toggle(p.id)}
              aria-label={t("remove") + " " + name}
            >
              <Icon name="close" size={18} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
