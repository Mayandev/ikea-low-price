import { useRef, useState } from "react";
import Link from "next/link";
import { levels, readMax } from "@/budget";
import { useLocale } from "@/i18n";
import { markets, Market } from "@/world";
import { event as track } from "@/utils/ga";
import { Icon } from "./Icon";

type Props = {
  market: Market;
  max: number;
  href: (next: number) => { pathname: string; query: Record<string, string> };
  apply: (next: number) => void;
};

export default function BudgetPicker({ market, max, href, apply }: Props) {
  const { t, amount, locale } = useLocale();
  const [editing, setEditing] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const custom = !!max && !levels[market].includes(max);
  const currency = markets[market].currency;
  const label = t("maxPrice") + " · " + currency;
  const customLabel =
    t("custom") + " · " + label + (custom ? " · " + amount(market, max) : "");
  const step = market === "jp" ? 1 : 0.01;
  const endEdit = () => {
    setEditing(false);
    trigger.current?.focus();
  };
  return (
    <div className="budget-picker" data-market={market}>
      <nav aria-label={label}>
        <div className="budget-choices">
          {[0, ...levels[market]].map((value) => (
            <Link
              key={value}
              href={href(value)}
              prefetch={false}
              scroll={false}
            >
              <a
                aria-current={max === value ? "true" : undefined}
                aria-label={
                  value ? t("within", amount(market, value)) : t("unlimited")
                }
                onClick={() => {
                  setEditing(false);
                  track("select_budget", {
                    market,
                    currency,
                    level: value || "any",
                  });
                }}
              >
                <span className="budget-short">
                  {value ? amount(market, value, true) : t("unlimited")}
                </span>
                <span className="budget-full">
                  {value
                    ? t("within", amount(market, value, true))
                    : locale === "zh-CN"
                    ? "不限预算"
                    : t("unlimited")}
                </span>
              </a>
            </Link>
          ))}
        </div>
        <button
          className="custom-budget"
          type="button"
          ref={trigger}
          aria-expanded={editing}
          aria-label={customLabel}
          title={customLabel}
          aria-controls={editing ? "price-limit" : undefined}
          data-active={custom}
          onClick={() => setEditing(!editing)}
        >
          <Icon name="adjust" size={17} />
          <span>{custom ? amount(market, max, true) : t("custom")}</span>
        </button>
      </nav>
      {editing && (
        <form
          id="price-limit"
          className="price-limit"
          onSubmit={(e) => {
            e.preventDefault();
            const value = readMax(String(field.current?.valueAsNumber), market);
            if (!value) return;
            apply(value);
            endEdit();
            track("select_budget", { market, currency, level: "custom" });
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") endEdit();
          }}
        >
          <label>
            {currency}
            <input
              aria-label={label}
              type="number"
              required
              min={step}
              max={9999999}
              step={step}
              ref={field}
              inputMode={market === "jp" ? "numeric" : "decimal"}
              autoFocus
              defaultValue={max || ""}
              placeholder={t("maxPrice")}
            />
          </label>
          <button type="submit" aria-label={t("apply")}>
            <Icon name="check" size={15} />
            <span>{t("apply")}</span>
          </button>
          <button type="button" aria-label={t("close")} onClick={endEdit}>
            <Icon name="close" size={18} />
          </button>
        </form>
      )}
    </div>
  );
}
