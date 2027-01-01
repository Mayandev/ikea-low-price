/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useLocale } from "@/i18n";
import { studioText } from "@/studioText";
import { productHref } from "@/fit";
import { cents } from "@/planning";
import { kindLabel } from "@/furniture";
import {
  Accent,
  Accents,
  DecorKind,
  additions,
  availableDecor,
  decorKinds,
  roomTotal,
} from "@/studioDecor";
import type { StudioPlan } from "@/studioPlans";
import type { Market } from "@/world";
import PriceTag from "@/components/PriceTag";
import { Icon } from "./Icon";
import css from "@/styles/decor.module.css";
import { event } from "@/utils/ga";

export type DecorState = {
  items?: Accents;
  rounds?: Partial<Record<DecorKind, number>>;
};
export default function DecorShelf({
  choices,
  market,
  plan,
  selection = {},
  budget,
  change,
}: {
  choices: Accent[];
  market: Market;
  plan: StudioPlan;
  selection?: DecorState;
  budget: number;
  change: (state: DecorState) => void;
}) {
  const { locale, label, amount } = useLocale();
  const text = studioText(locale);
  const { items = {}, rounds = {} } = selection;
  const total = roomTotal(plan, items);
  const left = (cents(budget) - cents(total)) / 100;
  function pick(kind: DecorKind, value?: Accent) {
    const next = { ...items };
    if (value) next[kind] = value;
    else delete next[kind];
    change({ items: next, rounds });
    event("studio_decor", {
      market,
      category: kind,
      method: !value ? "remove" : items[kind] ? "replace" : "add",
    });
  }
  const hasRoom = decorKinds.some(
    (kind) =>
      !items[kind] && availableDecor(choices, kind, items, budget, plan, 0)
  );
  return (
    <section
      className={css.shelf}
      id="room-decor"
      aria-labelledby="decor-title"
    >
      <div className={css.head}>
        <div>
          <h2 id="decor-title">{text("decorTitle")}</h2>
          <p>{text("decorHelp")}</p>
        </div>
        <div className={css.totals} aria-live="polite" aria-atomic="true">
          <strong>
            {text("decorTotal")} {amount(market, total, true)}
          </strong>
          <span>
            {text("left")} {amount(market, left, true)}
          </span>
        </div>
      </div>
      <div className={css.options}>
        {decorKinds.map((kind) => {
          const category = label(kindLabel(kind));
          const current = items[kind];
          const round = rounds[kind] || 0;
          const next = availableDecor(
            choices,
            kind,
            items,
            budget,
            plan,
            round
          );
          const row =
            current || next || choices.find((item) => item.kind === kind);
          if (!row) return null;
          const canSwap = current
            ? next
            : availableDecor(
                choices,
                kind,
                { ...items, [kind]: row },
                budget,
                plan,
                round
              );
          const href = productHref(row.id, market);
          return (
            <article
              key={kind}
              data-selected={!!current}
              data-kind={kind}
              data-item={row.id}
            >
              <div className={css.heading}>
                <h3>{category}</h3>
                <button
                  type="button"
                  className={css.swap}
                  disabled={!canSwap || (!current && !next)}
                  aria-label={text("decorSwap") + " · " + category}
                  title={text("decorSwap")}
                  onClick={() => {
                    if (current) pick(kind, next);
                    else
                      change({
                        items,
                        rounds: { ...rounds, [kind]: round + 1 },
                      });
                  }}
                >
                  <Icon name="shuffle" size={16} />
                </button>
              </div>
              <Link href={href} prefetch={false}>
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  className={css.product}
                >
                  <img
                    key={row.id}
                    loading="lazy"
                    src={row.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                  />
                  <b>{row.name}</b>
                  <PriceTag
                    offer={row}
                    value={amount(market, row.price, true)}
                  />
                </a>
              </Link>
              <button
                className={css.add}
                type="button"
                disabled={!current && !next}
                aria-pressed={!!current}
                aria-label={
                  text(
                    current ? "decorRemove" : next ? "decorAdd" : "decorOver"
                  ) +
                  " · " +
                  row.name +
                  " · " +
                  category
                }
                onClick={() => pick(kind, current ? undefined : next)}
              >
                {(current || next) && (
                  <Icon name={current ? "check" : "plus"} size={16} />
                )}
                {text(
                  current ? "decorRemove" : next ? "decorAdd" : "decorOver"
                )}
              </button>
            </article>
          );
        })}
      </div>
      {!hasRoom && additions(items).length < decorKinds.length && (
        <p className={css.limit}>{text("decorLimit")}</p>
      )}
    </section>
  );
}
