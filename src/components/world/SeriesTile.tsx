import { useState } from "react";
import { useLocale } from "@/i18n";
import { current, formatId, Market, Meta, Product } from "@/world";
import { event as track } from "@/utils/ga";
import { Photo, Tile } from "./Shell";

type Props = {
  products: Product[];
  market: Market;
  meta: Meta;
  priority?: boolean;
  added?: string;
};

export default function SeriesTile({
  products,
  market,
  meta,
  priority,
  added,
}: Props) {
  const { t, money, locale, productLabel } = useLocale();
  const [chosen, setChosen] = useState<string>();
  const selection = products.find((p) => p.id === chosen) || products[0];
  if (!selection) return null;
  const count = t("seriesVariants", products.length);
  const descriptionFor = (p: Product) =>
    current(p, market).description ||
    (market === "cn" && locale === "zh-CN" ? p.cnDescription : productLabel(p));
  return (
    <div className="series-tile">
      <Tile
        product={selection}
        section={market}
        meta={meta}
        priority={priority}
        description={
          products.length > 1 ? descriptionFor(selection) : undefined
        }
        added={added ? current(selection, market).added : undefined}
      />
      {products.length > 1 && (
        <div
          className="series-options"
          role="group"
          aria-label={selection.name + " · " + count}
        >
          <div className="series-caption">
            <span>{count}</span>
            <span aria-live="polite">
              <span className="sr-only">{t("item")} </span>
              {formatId(selection.id)}
            </span>
          </div>
          {products.map((p) => {
            const label = [
              p.name,
              descriptionFor(p),
              money(current(p, market)),
              t("item") + " " + formatId(p.id),
            ].join(" · ");
            return (
              <button
                key={p.id}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={selection.id === p.id}
                onClick={() => {
                  if (selection.id === p.id) return;
                  setChosen(p.id);
                  track("select_variant", { market, item_id: p.id });
                }}
              >
                <Photo product={p} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
