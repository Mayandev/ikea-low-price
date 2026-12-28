import { useRef, useState } from "react";
import { readMax } from "@/budget";
import { useLocale } from "@/i18n";
import { cents } from "@/planning";
import { Market, markets } from "@/world";
import { Icon } from "./Icon";

type Props = {
  market: Market;
  limit: number;
  total: number;
  apply: (value: number) => void;
  optional?: boolean;
};
export default function SpendingLimit({
  market,
  limit,
  total,
  apply,
  optional,
}: Props) {
  const { t, money } = useLocale();
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const balance = cents(limit) - cents(total);
  const diff = money({ key: market, price: Math.abs(balance) / 100 });
  const step = market === "jp" ? 1 : 0.01;
  const currency = markets[market].currency;
  function close() {
    setEditing(false);
    trigger.current?.focus();
  }
  return (
    <div className="spending" data-over={balance < 0}>
      <div className="spending-line">
        <button
          type="button"
          className="budget-toggle"
          ref={trigger}
          aria-expanded={editing}
          aria-label={
            t("adjustBudget") +
            " · " +
            (limit ? money({ key: market, price: limit }) : currency)
          }
          onClick={() => setEditing(!editing)}
        >
          <span>{t("myBudget")}</span>
          {!!limit && <b>{money({ key: market, price: limit })}</b>}
          <Icon name="edit" size={15} />
        </button>
        {limit > 0 && (
          <strong role="status">
            {balance === 0
              ? t("exact")
              : t(balance > 0 ? "remaining" : "excess", diff)}
          </strong>
        )}
      </div>
      {limit > 0 && (
        <div className="spending-track" aria-hidden="true">
          <div style={{ width: Math.min(100, (total / limit) * 100) + "%" }} />
        </div>
      )}
      {editing && (
        <form
          className="limit-editor"
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          onSubmit={(e) => {
            e.preventDefault();
            const field = e.currentTarget.elements.namedItem(
              "budget"
            ) as HTMLInputElement;
            const value = readMax(String(field.valueAsNumber), market);
            if (!value) return;
            apply(value);
            close();
          }}
        >
          <label>
            {currency}
            <input
              name="budget"
              autoFocus
              required
              type="number"
              min={step}
              step={step}
              max={9999999}
              defaultValue={limit || ""}
              inputMode={market === "jp" ? "numeric" : "decimal"}
              aria-label={t("myBudget") + " · " + currency}
            />
          </label>
          <button type="submit">{t("apply")}</button>
          <button type="button" onClick={close} aria-label={t("close")}>
            <Icon name="close" size={16} />
          </button>
          {optional && limit > 0 && (
            <button
              type="button"
              onClick={() => {
                apply(0);
                close();
              }}
            >
              {t("clearBudget")}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
