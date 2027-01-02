import { localQuery, readLocal } from "@/localFilters";
import { useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { readMax } from "@/budget";
import { useLocale } from "@/i18n";
import { ideaPath, Scene } from "@/ideas";
import {
  cents,
  decode,
  encode,
  priceIn,
  Selection,
  suggestions,
} from "@/planning";
import { quote } from "@/shopping";
import { Market, marketDate, Meta, Product, current } from "@/world";
import { rememberPrices } from "@/watch";
import { countActivity } from "@/utils/popularity";
import { event as track } from "@/utils/ga";
import PriceTag, { priceTicket } from "@/components/PriceTag";
import { thumbnailFor } from "@/thumb";
import ShareButton from "./ShareButton";
import { Favorites, Photo, Tile } from "./Shell";
import { Icon } from "./Icon";
import SpendingLimit from "./SpendingLimit";

export type IdeaItems = {
  products: Product[];
  meta: Meta;
  market: Market;
  scene: Scene;
  options: Record<string, Product[]>;
  descriptions: Record<string, string>;
};
type State = { budget: number; picks: Selection };
type Dialog = HTMLDialogElement & { showModal: () => void; close: () => void };

export default function IdeaPlanner({
  market,
  scene,
  meta,
  products,
  options,
  descriptions,
  limit,
}: IdeaItems & { limit: number }) {
  const router = useRouter();
  const { t, money, url, locale, unit, terms } = useLocale();
  const { ids, add } = useContext(Favorites);
  const [previous, setPrevious] = useState<State>();
  const [swap, setSwap] = useState<number>();
  const [copied, setCopied] = useState<"done" | "manual">();
  const dialog = useRef<Dialog>(null);
  const slots = products.map((p) => ({
    base: p.id,
    options: [p, ...options[p.id]],
  }));
  const defaults = products.map((product) => ({ product, included: true }));
  const params = readLocal(router.query);
  const parsed = decode(slots, params.picks);
  const picks = parsed || defaults;
  const budget = readMax(params.budget, market) || limit;
  const stale =
    (!parsed && params.picks !== undefined) ||
    (params.budget !== undefined && !readMax(params.budget, market));
  const path = ideaPath(market, scene);
  const changed = encode(picks) !== encode(defaults) || budget !== limit;
  const items = picks.filter((p) => p.included).map((p) => p.product);
  const { total } = quote(items, market);
  const saved = items.length > 0 && items.every((p) => ids.includes(p.id));
  const { best, next, combinations } = suggestions(
    slots,
    picks,
    market,
    budget
  );
  const saving = best ? cents(total) - best.cents : 0;
  const reduce = best && best.count < items.length;
  const cost = (value: number) => money({ key: market, price: value / 100 });
  function planFields(state: State) {
    const fields: Record<string, string> = {};
    if (state.budget !== limit) fields.budget = String(state.budget);
    if (encode(state.picks) !== encode(defaults))
      fields.picks = encode(state.picks);
    return fields;
  }
  function update(selection: Selection, action: string, value = budget) {
    setPrevious(action === "undo" ? undefined : { picks, budget });
    setCopied(undefined);
    const query = localQuery(planFields({ picks: selection, budget: value }));
    router.replace({ pathname: path, query }, undefined, {
      shallow: true,
      scroll: false,
    });
    track("edit_idea", {
      scene,
      market,
      action,
      selected_count: selection.filter((p) => p.included).length,
    });
  }
  const shared = new URLSearchParams(planFields({ picks, budget })).toString();
  const sharePath = path + (shared ? "#plan:" + shared : "");
  const share = url(sharePath);
  async function copy() {
    try {
      await navigator.clipboard.writeText(share);
      setCopied("done");
      track("copy_idea", { market, scene });
    } catch {
      setCopied("manual");
    }
  }
  useEffect(() => {
    if (copied !== "done") return;
    const timer = window.setTimeout(() => setCopied(undefined), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    const el = dialog.current;
    if (swap === undefined || !el) return;
    const dismiss = () => setSwap(undefined);
    el.addEventListener("close", dismiss);
    el.showModal();
    return () => el.removeEventListener("close", dismiss);
  }, [swap]);
  return (
    <section className="planner" aria-label={t("myBudget")}>
      {stale && <p role="status">{t("expiredPlan")}</p>}
      <section className="set-bar">
        <div className="plan-total" aria-live="polite" aria-atomic="true">
          <div>
            <h2>{t("setPrice", items.length)}</h2>
            <small>{t("checked", marketDate(market, meta))}</small>
          </div>
          <PriceTag value={money({ key: market, price: total })} />
        </div>
        <SpendingLimit
          market={market}
          limit={budget}
          total={total}
          apply={(value) => update(picks, "budget", value)}
        />
        <div className="plan-main">
          <button
            type="button"
            className="shuffle"
            disabled={!next}
            title={t("affordablePicks", combinations)}
            onClick={() => next && update(next.picks, "shuffle")}
          >
            <Icon name="shuffle" size={18} />
            {t("shuffle")}
          </button>
          {saved ? (
            <Link href={"/saved?market=" + market}>
              <a className="set-action">
                <Icon name="check" size={17} />
                {t("inList")}
                <Icon name="right" size={16} />
              </a>
            </Link>
          ) : (
            <button
              type="button"
              className="set-action"
              disabled={!items.length}
              onClick={() => {
                rememberPrices(items, market, meta);
                for (const { id } of items) {
                  if (!ids.includes(id)) countActivity(market, id, "save");
                }
                add(items.map((p) => p.id));
                track("save_idea", {
                  market,
                  scene,
                  selected_count: items.length,
                });
              }}
            >
              <Icon name="heart" size={18} />
              {t(items.length === slots.length ? "saveSet" : "selectedSet")}
            </button>
          )}
        </div>
      </section>
      <div className="plan-tools">
        {best && saving > 0 && (
          <button
            className="minimize"
            type="button"
            onClick={() => update(best.picks, reduce ? "fit" : "minimize")}
          >
            <Icon name="down" size={15} />
            {reduce ? t("keepCount", best.count) : t("cutCost", cost(saving))}
          </button>
        )}
        {(previous || changed || stale) && (
          <div className="plan-secondary">
            {previous && (
              <button
                type="button"
                onClick={() => update(previous.picks, "undo", previous.budget)}
              >
                <Icon name="back" size={15} />
                {t("undoPlan")}
              </button>
            )}
            {(changed || stale) && (
              <button
                type="button"
                onClick={() => update(defaults, "reset", limit)}
              >
                <Icon name="reset" size={15} />
                {t("resetPlan")}
              </button>
            )}
          </div>
        )}
        <div className="plan-share">
          <button
            className="copy-plan"
            aria-describedby={changed ? "plan-sharing" : undefined}
            type="button"
            onClick={copy}
            aria-live="polite"
          >
            <Icon name={copied === "done" ? "check" : "link"} size={16} />
            {t(copied === "done" ? "copied" : "shareCopy")}
          </button>
          <ShareButton
            kind="plan"
            market={market}
            path={sharePath}
            title={[
              t(scene),
              t(market),
              money({ key: market, price: total }),
            ].join(" · ")}
            items={
              items.length
                ? {
                    total: money({ key: market, price: total }),
                    rows: items.map((product) => {
                      const offer = current(product, market);
                      return {
                        name:
                          locale === "zh-CN" && product.cnName
                            ? product.cnName
                            : product.name,
                        price: money(offer),
                        ticket: !!priceTicket(offer),
                        render: thumbnailFor(product.image, product.id),
                      };
                    }),
                  }
                : undefined
            }
          />
        </div>
      </div>
      {changed && (
        <p id="plan-sharing" className="plan-hint">
          {t("sharePlanNotice")}
        </p>
      )}
      {copied === "manual" && (
        <input
          className="copy-manual"
          aria-label={t("sharePlan")}
          autoFocus
          readOnly
          value={share}
          onFocus={(e) => e.target.select()}
        />
      )}
      <p className="plan-hint" role="status">
        {!items.length
          ? t("noneSelected")
          : !best
          ? t("budgetTooSmall")
          : t("plannerHint")}
      </p>
      <div className="product-grid">
        {picks.map(({ product: p, included }, i) => (
          <div
            className="plan-item"
            key={slots[i].base}
            data-skipped={!included}
          >
            <label className="pick-item">
              <input
                type="checkbox"
                checked={included}
                aria-label={t(included ? "picked" : "skipped") + " " + p.name}
                onChange={() =>
                  update(
                    picks.map((v, j) =>
                      i === j ? { ...v, included: !included } : v
                    ),
                    "toggle"
                  )
                }
              />
              <span>{t(included ? "picked" : "skipped")}</span>
            </label>
            <Tile
              product={p}
              meta={meta}
              section={market}
              priority
              description={descriptions[p.id]}
            />
            {included && slots[i].options.length > 1 && (
              <button
                className="swap"
                type="button"
                onClick={() => setSwap(i)}
                aria-label={t("swapTitle", p.name)}
                aria-haspopup="dialog"
              >
                <Icon name="compare" size={16} />
                {t("swap")}
                <span>{slots[i].options.length - 1}</span>
              </button>
            )}
          </div>
        ))}
      </div>
      {swap !== undefined && (
        <dialog
          ref={dialog}
          className="swap-dialog"
          aria-labelledby="swap-title"
          onClick={(e) => {
            if (e.target === dialog.current) dialog.current?.close();
          }}
        >
          <div>
            <header>
              <h2 id="swap-title">
                {t("swapTitle", picks[swap].product.name)}
              </h2>
              <button
                type="button"
                aria-label={t("close")}
                onClick={() => dialog.current?.close()}
              >
                <Icon name="close" />
              </button>
            </header>
            <p>{t("swapHint")}</p>
            {slots[swap].options.map((p) => {
              const offer = current(p, market);
              const active = p === picks[swap].product;
              const diff =
                priceIn(p, market) - priceIn(picks[swap].product, market);
              return (
                <button
                  className="swap-option"
                  type="button"
                  key={p.id}
                  disabled={active}
                  onClick={() => {
                    update(
                      picks.map((v, j) =>
                        j === swap ? { product: p, included: true } : v
                      ),
                      "swap"
                    );
                    dialog.current?.close();
                  }}
                >
                  <span className="photo">
                    <Photo product={p} priority />
                  </span>
                  <span>
                    <b>
                      {market === "cn" && locale === "zh-CN"
                        ? p.cnName
                        : p.name}
                    </b>
                    <small>
                      {descriptions[p.id]}{" "}
                      {offer.unit && " · " + unit(offer.unit)} {terms(offer)}
                    </small>
                  </span>
                  <span>
                    <PriceTag offer={offer} value={money(offer)} />
                    <small data-lower={diff < 0}>
                      {active
                        ? t("picked")
                        : diff
                        ? t(
                            diff < 0 ? "lowerPrice" : "higherPrice",
                            cost(Math.abs(diff))
                          )
                        : t("samePrice")}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
        </dialog>
      )}
    </section>
  );
}
