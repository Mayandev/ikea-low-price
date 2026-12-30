import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Axis, axes } from "@/fit";
import { useLocale } from "@/i18n";
import {
  canMeasure,
  Point,
  project,
  spanCm,
  stableHit,
  startMeasurement,
} from "@/measure";
import { Icon } from "./Icon";

const names = { w: "fitWidth", d: "fitDepth", h: "fitHeight" } as const;
type Reading = {
  axis: Axis;
  start?: Point;
  end?: Point;
  aim?: Point;
  time?: number;
  samples: Point[];
};
type Display = {
  axis: Axis;
  step: "start" | "end" | "review";
  ready: boolean;
  guide:
    | "loading"
    | "measureScan"
    | "measureSteady"
    | "measureFirst"
    | "measureAbove"
    | "measureAcross"
    | "measureCheck";
  cm?: number;
};
type Failure = "measureDenied" | "measureUnavailable";

export default function ArMeasure({
  onMeasure,
  initial = "w",
}: {
  onMeasure: (axis: Axis, cm: number) => void;
  initial?: Axis;
}) {
  const { t } = useLocale();
  const [supported, setSupported] = useState(false);
  const [display, setDisplay] = useState<Display>();
  const [failure, setFailure] = useState<Failure>();
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const line = useRef<SVGLineElement>(null);
  const pin = useRef<SVGCircleElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const camera = useRef<AbortController>();
  const reading = useRef<Reading>({ axis: initial, samples: [] });

  useEffect(() => {
    let mounted = true;
    canMeasure().then((ok) => {
      if (mounted) setSupported(ok);
    });
    return () => {
      mounted = false;
      camera.current?.abort();
    };
  }, []);

  const open = !!display;
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!supported) return null;

  function reset(axis = reading.current.axis) {
    reading.current = { axis, samples: [] };
    setDisplay({ axis, step: "start", ready: false, guide: "measureScan" });
  }

  function close(error?: Failure) {
    camera.current?.abort();
    camera.current = undefined;
    reading.current = { axis: initial, samples: [] };
    setDisplay(undefined);
    setFailure(error);
    trigger.current?.focus({ preventScroll: true });
  }

  function launch() {
    if (!root.current || camera.current) return;
    const controller = new AbortController();
    camera.current = controller;
    reading.current = { axis: initial, samples: [] };
    setFailure(undefined);
    setDisplay({
      axis: initial,
      step: "start",
      ready: false,
      guide: "loading",
    });
    startMeasurement(
      root.current,
      controller.signal,
      (view, hit) => {
        const r = reading.current;
        const now = performance.now();
        if (r.time && now - r.time > 250) r.samples.length = 0;
        r.time = now;
        r.aim = r.end || stableHit(r.samples, hit);
        const point = r.aim || hit;
        const a = view && r.start && project(view, r.start);
        const b = view && point && project(view, point);
        // The guide moves with the device at camera frame rate. React only
        // updates the controls when the state or rounded distance changes.
        if (line.current && pin.current && target.current) {
          line.current.style.display = a && b ? "" : "none";
          pin.current.style.display = a ? "" : "none";
          if (a) {
            pin.current.setAttribute("cx", a.x);
            pin.current.setAttribute("cy", a.y);
            line.current.setAttribute("x1", a.x);
            line.current.setAttribute("y1", a.y);
          }
          if (b) {
            line.current.setAttribute("x2", b.x);
            line.current.setAttribute("y2", b.y);
          }
          target.current.style.left = b?.x || "50%";
          target.current.style.top = b?.y || "50%";
          target.current.hidden = !!r.end && !b;
        }
        const cm = r.start && point && spanCm(r.axis, r.start, point);
        const ready = !!r.aim && (!r.start || !!cm);
        const guide = !hit
          ? "measureScan"
          : !r.aim
          ? "measureSteady"
          : !r.start
          ? "measureFirst"
          : r.axis === "h"
          ? "measureAbove"
          : "measureAcross";
        if (!r.end)
          setDisplay((last) =>
            last &&
            last.guide === guide &&
            last.cm === cm &&
            last.ready === ready
              ? last
              : {
                  axis: r.axis,
                  step: r.start ? "end" : "start",
                  ready,
                  guide,
                  cm,
                }
          );
      },
      () => reset(),
      close
    );
  }

  function mark() {
    const r = reading.current;
    if (!r.aim || !r.time) return;
    if (performance.now() - r.time > 250) {
      r.aim = undefined;
      r.samples.length = 0;
      setDisplay({
        axis: r.axis,
        step: r.start ? "end" : "start",
        ready: false,
        guide: "measureScan",
      });
      return;
    }
    if (!r.start) {
      r.start = r.aim;
      r.aim = undefined;
      r.samples.length = 0;
      setDisplay({
        axis: r.axis,
        step: "end",
        ready: false,
        guide: r.axis === "h" ? "measureAbove" : "measureAcross",
      });
      return;
    }
    const cm = spanCm(r.axis, r.start, r.aim);
    if (!cm) return;
    r.end = r.aim;
    setDisplay({
      axis: r.axis,
      step: "review",
      cm,
      ready: true,
      guide: "measureCheck",
    });
  }

  const review = display?.step === "review";
  const pending = display?.guide === "loading";
  return (
    <>
      <button
        type="button"
        className="ar-measure-trigger"
        ref={trigger}
        onClick={launch}
        aria-haspopup="dialog"
      >
        <Icon name="ruler" size={16} />
        {t("measureAR")}
      </button>
      {failure && (
        <p role="alert" className="ar-measure-error">
          {t(failure)}
        </p>
      )}
      {createPortal(
        <div
          ref={root}
          className="ar-ruler"
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-label={t("measureAR")}
          aria-busy={pending}
          hidden={!open}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") close();
            if (event.key === "Tab") {
              const buttons = root.current!.querySelectorAll<HTMLButtonElement>(
                "button:not(:disabled)"
              );
              const first = buttons[0],
                last = buttons[buttons.length - 1];
              if (
                event.shiftKey
                  ? event.target === first || event.target === root.current
                  : event.target === last
              ) {
                event.preventDefault();
                (event.shiftKey ? last : first)?.focus();
              }
            }
          }}
        >
          {display && (
            <>
              <svg className="ar-ruler-guide" aria-hidden="true">
                <line ref={line} stroke="#ffda28" strokeWidth="3" />
                <circle
                  ref={pin}
                  cx="-20"
                  r="7"
                  fill="#ffda28"
                  stroke="white"
                  strokeWidth="2"
                />
              </svg>
              <div
                className="ar-ruler-target"
                data-ready={display.ready}
                ref={target}
                aria-hidden="true"
              />
              <div className="ar-ruler-top">
                <strong>
                  <Icon name="ruler" size={19} />
                  {t("measureAR")}
                </strong>
                <button
                  type="button"
                  aria-label={t("close")}
                  onClick={() => close()}
                >
                  <Icon name="close" />
                </button>
              </div>
              <div className="ar-ruler-controls">
                <div
                  role="group"
                  aria-label={t("fitSpace")}
                  className="ar-ruler-tabs"
                >
                  {axes.map((axis) => (
                    <button
                      type="button"
                      key={axis}
                      aria-pressed={axis === display.axis}
                      disabled={pending}
                      onClick={() => {
                        if (axis !== display.axis) reset(axis);
                      }}
                    >
                      {t(names[axis])}
                    </button>
                  ))}
                </div>
                {display.cm && (
                  <strong
                    className="ar-ruler-length"
                    aria-live={review ? "polite" : "off"}
                  >
                    ≈ {display.cm} cm
                  </strong>
                )}
                <p role="status">{t(display.guide)}</p>
                <div className="ar-ruler-actions">
                  {display.step !== "start" && (
                    <button type="button" onClick={() => reset()}>
                      <Icon name="reset" size={18} />
                      {t("measureReset")}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!display.ready}
                    onClick={() => {
                      if (review && display.cm) {
                        onMeasure(display.axis, display.cm);
                        close();
                      } else mark();
                    }}
                  >
                    {review ? (
                      <Icon name="check" />
                    ) : (
                      <span>{display.step === "start" ? 1 : 2}</span>
                    )}
                    {review
                      ? t("measureApply", t(names[display.axis]))
                      : t(
                          display.step === "start"
                            ? "measureStart"
                            : "measureEnd"
                        )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>,
        document.body
      )}
    </>
  );
}
