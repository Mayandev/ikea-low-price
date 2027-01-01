import { productHref, Space } from "@/fit";
import { TileFit } from "./SpaceFit";
import Link from "next/link";
import PriceTag from "@/components/PriceTag";
import { useLocale } from "@/i18n";
import { nearBudget } from "@/nearBudget";
import { event as track, itemEvent } from "@/utils/ga";
import { Market, markets, Meta, Product } from "@/world";
import { Photo, Save } from "./Shell";

type Props = {
  products: Product[];
  space?: Space;
  market: Market;
  max: number;
  meta: Meta;
  onRaise: (limit: number) => void;
};

export default function NearBudget({
  products,
  space,
  market,
  max,
  meta,
  onRaise,
}: Props) {
  const { locale, t, amount, money, productLabel, terms, unit } = useLocale();
  const match = nearBudget(products, market, max);
  if (!match) return null;
  const { product, offer, gap } = match;
  const china = market === "cn" && locale === "zh-CN";
  return (
    <aside className="near-budget">
      <strong role="status">
        {t("nearestOverBudget", amount(market, gap))}
      </strong>
      <Link href={productHref(product.id, market, space)} prefetch={false}>
        <a
          className="near-product"
          onClick={() =>
            itemEvent("select_item", product, offer, {
              item_list_id: "near_budget",
            })
          }
        >
          <div className="photo">
            <Photo product={product} priority />
          </div>
          <div>
            <h3>{(china && product.cnName) || product.name}</h3>
            <p>
              {space && product.size ? (
                <TileFit
                  product={product}
                  size={product.size}
                  space={space}
                  chinese={china}
                />
              ) : (
                (china && product.cnDescription) || productLabel(product)
              )}
              {offer.unit && " · " + unit(offer.unit)}
            </p>
            <div className="tile-price">
              <PriceTag offer={offer} value={money(offer)} />
              {terms(offer) && <small>{terms(offer)}</small>}
            </div>
          </div>
        </a>
      </Link>
      <Save product={product} offer={offer} meta={meta} />
      <button
        type="button"
        className="near-raise"
        onClick={() => {
          track("select_budget", {
            market,
            currency: markets[market].currency,
            level: "near_budget",
          });
          onRaise(offer.price);
        }}
      >
        {t("raiseBudgetTo", amount(market, offer.price))}
      </button>
    </aside>
  );
}
