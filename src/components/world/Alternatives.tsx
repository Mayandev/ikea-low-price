import UnitRate from "./UnitRate";
import { compareUnitPrices, unitPrice } from "@/unitPrice";
import Link from "next/link";
import { useLocale } from "@/i18n";
import { Product, Detail, current, Meta } from "@/world";
import { cents } from "@/planning";
import { event as track } from "@/utils/ga";
import PriceTag from "@/components/PriceTag";
import { Photo, Save } from "./Shell";

export function descriptionLanguage(key: string) {
  return key === "de" ? "de" : key === "cn" ? "zh-CN" : "en";
}

export default function Alternatives({
  product,
  source,
  meta,
}: {
  meta: Meta;
  product: Product;
  source: Detail["sources"][number];
}) {
  const { key, alternatives } = source;
  const { t, money, locale, unit } = useLocale();
  if (!alternatives.length) return null;
  const target = current(product, key);
  const originalRate = unitPrice(source.description, target);
  return (
    <section
      className="lower-prices"
      id="lower-prices"
      aria-labelledby="lower-title"
    >
      <header>
        <h2 id="lower-title">{t("cheaper")}</h2>
        <Link href={"/alternatives/" + key}>{t("compareBrowse") + " →"}</Link>
      </header>
      <p>
        {t("localCompare", t(key), product.name, money(target))}{" "}
        {originalRate && <UnitRate market={key} rate={originalRate} />}
      </p>
      <div className="alternative-grid">
        {alternatives.map(({ product: p, description }) => {
          const offer = current(p, key);
          const rates = compareUnitPrices(
            originalRate,
            unitPrice(description, offer)
          );
          const diff = (cents(target.price) - cents(offer.price)) / 100;
          return (
            <article key={p.id}>
              <Link
                href={"/product/" + p.id + "?market=" + key}
                prefetch={false}
              >
                <a
                  onClick={() =>
                    track("view_alternative", {
                      market: key,
                      item_id: p.id,
                      source_id: product.id,
                    })
                  }
                >
                  <div className="photo">
                    <Photo product={p} />
                  </div>
                  <div>
                    <h3>
                      {key === "cn" && locale === "zh-CN" ? p.cnName : p.name}
                    </h3>
                    <p lang={descriptionLanguage(key)}>
                      {description}
                      {offer.unit && " · " + unit(offer.unit)}
                    </p>
                    <div className="alt-price">
                      <PriceTag offer={offer} value={money(offer)} />
                      <span>
                        {t("lowerPrice", money({ key, price: diff }))}
                      </span>
                    </div>
                    {rates && <UnitRate market={key} rate={rates.right} />}
                    {rates && rates.right.price > rates.left.price && (
                      <small className="rate-warning">{t("unitWarning")}</small>
                    )}
                  </div>
                </a>
              </Link>
              <Save product={p} offer={offer} meta={meta} />
            </article>
          );
        })}
      </div>
    </section>
  );
}
