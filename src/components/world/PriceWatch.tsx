import Link from "next/link";
import { useContext, useEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { itemEvent, event as track } from "@/utils/ga";
import {
  Market,
  markets,
  marketKeys,
  Meta,
  Offer,
  Product,
  formatId,
} from "@/world";
import {
  readWatches,
  rememberPrices,
  removePriceAlert,
  setPriceAlert,
  watchId,
  watchKey,
  watchStatus,
} from "@/watch";
import { Favorites } from "./Shell";
import { Icon } from "./Icon";

export function useWatches() {
  const [items, setItems] = useState<ReturnType<typeof readWatches>>({});
  useEffect(() => {
    const sync = () => setItems(readWatches());
    function changed(e: StorageEvent) {
      if (!e.key || e.key === watchKey) sync();
    }
    sync();
    window.addEventListener(watchKey, sync);
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener(watchKey, sync);
      window.removeEventListener("storage", changed);
    };
  }, []);
  return items;
}

const messages = {
  missing: "watchMissing",
  gap: "watchGap",
  changed: "watchChanged",
  reached: "watchReached",
  drop: "watchDrop",
} as const;

export default function PriceWatch({
  product,
  offer,
  meta,
}: {
  product: Product;
  offer: Offer;
  meta: Meta;
}) {
  const { t, money, unit } = useLocale();
  const { add, ids } = useContext(Favorites);
  const { id } = product;
  const market = offer.key;
  const saved = ids.includes(id);
  const watches = useWatches();
  const watch = saved ? watches[watchId(market, id)] : undefined;
  const status = watch && watchStatus(watch, offer, meta);
  const paused = status === "gap" || status === "changed";
  const target = watch?.target;
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const step = market === "jp" ? 1 : 0.01;
  const amount = (price: number) => money({ key: market, price });
  const close = () => {
    setEditing(false);
    setError(false);
    trigger.current?.focus();
  };
  function change(
    action: "set_price_alert" | "reset_price_watch" | "remove_price_alert",
    price?: number
  ) {
    const ok =
      action === "remove_price_alert"
        ? removePriceAlert(id, market)
        : setPriceAlert(id, offer, meta, price);
    if (!ok) {
      setError(true);
      return;
    }
    if (!saved) {
      add([id]);
      itemEvent("add_to_wishlist", product, offer, {
        method: "price_alert",
      });
    }
    track(action, { item_id: id, market });
    close();
  }
  return (
    <div id="price-watch" className="price-watch" data-status={status}>
      <div className="watch-line">
        <strong>
          <Icon name="trend" size={17} />
          {t("watchTitle")} · {t(market)}
        </strong>
        <button
          type="button"
          className="watch-toggle"
          ref={trigger}
          aria-expanded={editing}
          onClick={() => (editing ? close() : setEditing(true))}
        >
          {target ? t("watchEdit") : t("watchSet")}
          <Icon name={editing ? "close" : "edit"} size={15} />
        </button>
      </div>
      <div role="status" className="watch-state">
        {status && status !== "waiting" && <b>{t(messages[status])}</b>}
        {target && (
          <strong>
            {t("watchTarget")} {amount(target)}
          </strong>
        )}
        {watch && !paused && (
          <span>
            {t("watchStarting")} {amount(watch.price)} · {watch.day}
          </span>
        )}
        {paused && !target && (
          <button type="button" onClick={() => change("reset_price_watch")}>
            {t("watchReset")}
          </button>
        )}
      </div>
      {editing && (
        <form
          className="watch-editor"
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          onSubmit={(e) => {
            e.preventDefault();
            const input = e.currentTarget.elements.namedItem(
              "target"
            ) as HTMLInputElement;
            change("set_price_alert", input.valueAsNumber);
          }}
        >
          <label>
            {markets[market].currency}
            <input
              autoFocus
              name="target"
              aria-label={t("watchTarget") + " · " + markets[market].currency}
              aria-describedby="price-watch-note"
              required
              type="number"
              inputMode={market === "jp" ? "numeric" : "decimal"}
              min={step}
              max={Math.round((offer.price - step) * 100) / 100}
              step={step}
              defaultValue={target ?? ""}
            />
            {offer.unit && " / " + unit(offer.unit)}
          </label>
          <button type="submit">{t(saved ? "apply" : "watchSave")}</button>
          {target && (
            <button type="button" onClick={() => change("remove_price_alert")}>
              {t("watchCancel")}
            </button>
          )}
          <span id="price-watch-note">{t("watchBelow", money(offer))}</span>
        </form>
      )}
      {error && <p role="alert">{t("watchUnavailable")}</p>}
      <p>
        {t("watchLocal")}{" "}
        {saved && (
          <Link href={"/saved?market=" + market}>{t("inList") + " →"}</Link>
        )}
      </p>
    </div>
  );
}

// Check all saved articles, including rows hidden by a search or pagination.
// Only an explicitly requested target should interrupt another market's list.
export function PriceNotices({
  market,
  products,
  meta,
}: {
  market: Market;
  products: Product[];
  meta: Meta;
}) {
  const { ids } = useContext(Favorites);
  const { t, money } = useLocale();
  const watches = useWatches();
  const [error, setError] = useState(false);
  useEffect(() => {
    // Seed legacy favorites from the first available quote, never a guessed date.
    setError(!rememberPrices(products, market, meta));
  }, [products, market, meta]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const notices = ids.flatMap((id) => {
    const product = byId.get(id);
    return marketKeys.flatMap((key) => {
      const watch = watches[watchId(key, id)];
      if (!watch || (market !== key && !watch.target)) return [];
      const offer = product?.offers.find((o) => o.key === key);
      const status = watchStatus(watch, offer, meta);
      if (
        status === "waiting" ||
        (!watch.target && status === "missing") ||
        (market !== key && status === "drop")
      )
        return [];
      const hit = status === "reached" || status === "drop";
      const content = (
        <>
          <b>{t(messages[status])}</b>
          <span>
            {t(key)} · {product?.name} {formatId(id)}
          </span>
          {status === "reached" && offer && watch.target && (
            <span>
              {money(offer)} · {t("watchTarget")}{" "}
              {money({ key, price: watch.target })}
            </span>
          )}
          {status === "drop" && offer && (
            <span>
              <s>{money({ key, price: watch.price })}</s> → {money(offer)}
            </span>
          )}
        </>
      );
      return (
        <div key={watchId(key, id)} data-hit={hit}>
          {offer ? (
            <Link
              href={"/product/" + id + "?market=" + key + "#price-watch"}
              prefetch={false}
            >
              <a
                onClick={() => {
                  if (hit)
                    track("open_price_alert", { item_id: id, market: key });
                }}
              >
                {content}
                <Icon name="right" size={15} />
              </a>
            </Link>
          ) : (
            <>
              {content}
              <button
                onClick={() => {
                  if (removePriceAlert(id, key))
                    track("remove_price_alert", { item_id: id, market: key });
                  else setError(true);
                }}
              >
                {t("watchCancel")}
              </button>
            </>
          )}
        </div>
      );
    });
  });
  if (!notices.length && !error) return null;
  return (
    <aside className="watch-notices" aria-label={t("watchTitle")}>
      {error && <p role="alert">{t("watchUnavailable")}</p>}
      {notices}
    </aside>
  );
}
