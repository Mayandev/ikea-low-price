import { localQuery, readLocal } from "@/localFilters";
import { useState } from "react";
import { useRouter } from "next/router";
import {
  Axis,
  axes,
  clearance,
  fits,
  readSpace,
  Size,
  Space,
  spaceQuery,
} from "@/fit";
import { useLocale } from "@/i18n";
import type { Market, Product } from "@/world";
import { event as track } from "@/utils/ga";
import { Icon } from "./Icon";
import ArMeasure from "./ArMeasure";
import FitDiagram from "./FitDiagram";

const names = { w: "fitWidth", d: "fitDepth", h: "fitHeight" } as const;

function useMeasures() {
  const { t, locale, productLabel } = useLocale();
  const labels = { w: t("fitW"), d: t("fitD"), h: t("fitH") };
  const number = (n: number) =>
    n.toLocaleString(locale, { useGrouping: false });
  const gap = (n: number) =>
    n === 0
      ? t("fitExact")
      : t(n > 0 ? "fitSpare" : "fitShort", number(Math.abs(n)));
  return { t, labels, number, gap, productLabel };
}

export function SpaceLimits({
  space,
  clear,
}: {
  space: Space;
  clear: () => void;
}) {
  const { t, labels, number } = useMeasures();
  const values = axes
    .map(
      (axis) =>
        space[axis] && labels[axis] + " ≤ " + number(space[axis]!) + " cm"
    )
    .filter(Boolean);
  return (
    <button
      className="fit-limits"
      type="button"
      onClick={clear}
      aria-label={t("fitClear") + " · " + values.join(", ")}
      title={t("fitClear")}
    >
      {values.join(" · ")} <Icon name="close" size={14} />
    </button>
  );
}

export function TileFit({
  size,
  space,
  product,
  chinese,
}: {
  size: Size;
  space: Space;
  product: Product;
  chinese: boolean;
}) {
  const { t, number, gap, productLabel } = useMeasures();
  // Listing names can show nominal sizes (e.g. mattress instead of bed frame).
  const kind =
    chinese && product.cnDescription
      ? product.cnDescription.replace(/，[\d.x]+ 厘米(\/)?/, (_, slash) =>
          slash ? "，" : ""
        )
      : productLabel(product);
  // Surface the tightest constraint on the card. Details show all three axes.
  const limits = axes.filter((axis) => space[axis] !== undefined);
  if (!limits.length) return null;
  const margin = (axis: Axis) => clearance(space[axis]!, size[axis]);
  const axis = limits.reduce((a, b) => (margin(a) <= margin(b) ? a : b));
  const left = margin(axis);
  return (
    <>
      {kind}
      <span className="fit-measures">
        {axes.map((axis) => number(size[axis])).join(" × ")} cm
      </span>
      <span className="fit-margin" data-tight={left === 0}>
        <Icon name="ruler" size={14} />
        {t(names[axis])} {number(size[axis])} cm · {gap(left)}
      </span>
    </>
  );
}

type Props = {
  market: Market;
  initial?: Space;
} & (
  | {
      size?: undefined;
      candidates?: Product[];
      onApply: (space?: Space) => void;
      onClose: () => void;
    }
  | {
      size: Size;
      onApply: (space: Space) => void;
    }
);

export function FitForm(props: Props) {
  const { initial, market, size } = props;
  const { t, labels, number, gap } = useMeasures();
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const values: Record<string, string> = {};
    for (const axis of axes)
      if (initial?.[axis]) values[axis] = number(initial[axis]!);
    return values;
  });
  const [active, setActive] = useState<Axis>();
  const [lastAxis, setLastAxis] = useState<Axis>();
  const space = readSpace(draft);
  const invalid = !space && axes.some((axis) => draft[axis]);
  const match = size && space && fits(size, space);
  const count =
    !props.size &&
    space &&
    props.candidates?.filter((p) => fits(p.size, space)).length;
  return (
    <form
      id="fit-form"
      className="fit-form"
      aria-label={t("fitTitle")}
      onSubmit={(e) => {
        e.preventDefault();
        if (!space) return;
        track("apply_fit", {
          market,
          placement: size ? "product" : "catalog",
          axis_count: Object.keys(space).length,
        });
        props.onApply(space);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !props.size) props.onClose();
      }}
    >
      <FitDiagram size={size || space || {}} active={active} labels={labels} />
      <div className="fit-intro">
        <h2 aria-live="polite" data-match={match}>
          {size && space ? t(match ? "fitMatch" : "fitMiss") : t("fitSpace")}
        </h2>
        <p>
          {size
            ? t("fitItem") +
              " · " +
              axes
                .map((axis) => labels[axis] + " " + number(size[axis]))
                .join(" × ") +
              " cm"
            : t("fitHint")}
        </p>
        <ArMeasure
          initial={lastAxis}
          onMeasure={(axis, cm) => {
            setLastAxis(axis);
            setDraft((previous) => ({ ...previous, [axis]: number(cm) }));
          }}
        />
      </div>
      <div className="fit-fields" role="group" aria-label={t("fitSpace")}>
        {axes.map((axis) => {
          const limit = space?.[axis];
          const left = size && limit ? clearance(limit, size[axis]) : undefined;
          return (
            <div key={axis}>
              <label>
                {t(names[axis])}
                <span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    aria-invalid={
                      !!draft[axis] && !readSpace({ [axis]: draft[axis] })
                    }
                    aria-describedby="fit-note"
                    placeholder={t("fitAny")}
                    value={draft[axis] ?? ""}
                    onFocus={() => {
                      setActive(axis);
                      setLastAxis(axis);
                    }}
                    onBlur={() => setActive(undefined)}
                    onChange={(e) =>
                      setDraft({ ...draft, [axis]: e.target.value })
                    }
                  />
                  cm
                </span>
              </label>
              {left !== undefined && (
                <small data-short={left < 0}>{gap(left)}</small>
              )}
            </div>
          );
        })}
      </div>
      <div className="fit-actions">
        <button className="fit-apply" type="submit" disabled={!space}>
          {size
            ? t("fitBrowse")
            : typeof count === "number"
            ? t("fitShow", count)
            : t("fitApply")}
        </button>
        {!props.size && initial && (
          <button type="button" onClick={() => props.onApply()}>
            {t("fitClear")}
          </button>
        )}
        {size && (space || invalid) && (
          <button type="button" onClick={() => setDraft({})}>
            {t("fitClear")}
          </button>
        )}
      </div>
      <p className="fit-note" id="fit-note" role="status" data-error={invalid}>
        {invalid ? t("fitInvalid") : t("fitNote")}
      </p>
      {!props.size && (
        <button
          className="fit-close"
          type="button"
          aria-label={t("close")}
          onClick={props.onClose}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </form>
  );
}

export function ProductFit({ size, market }: { size: Size; market: Market }) {
  const router = useRouter();
  const { t, number } = useMeasures();
  const space = readSpace(readLocal(router.query));
  return (
    <details className="product-fit" open={!!space}>
      <summary>
        <Icon name="ruler" size={18} />
        {t("fitTitle")}
        <span>{axes.map((axis) => number(size[axis])).join(" × ")} cm</span>
        <Icon name="down" size={16} />
      </summary>
      <FitForm
        key={JSON.stringify(space)}
        market={market}
        initial={space}
        size={size}
        onApply={(limits) =>
          router.push({
            pathname: "/",
            query: localQuery({ market, ...spaceQuery(limits) }),
          })
        }
      />
    </details>
  );
}
