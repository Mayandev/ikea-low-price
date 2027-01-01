import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/i18n";
import {
  canMeasure,
  Point,
  project,
  stableHit,
  startMeasurement,
} from "@/measure";
import { FloorReading, scanFloor } from "@/scanRoom";
import css from "@/styles/roomScan.module.css";
import { Icon } from "./Icon";

const copy = {
  title: ["扫描房间", "Scan room", "部屋をスキャン", "Raum scannen"],
  first: [
    "对准地面远端的左角",
    "Aim at the far left floor corner",
    "床の左奥の角に合わせる",
    "Hintere linke Bodenecke anvisieren",
  ],
  second: [
    "沿墙对准右角，测量宽度",
    "Aim at the far right corner for width",
    "右奥の角で幅を測る",
    "Breite an der hinteren rechten Ecke messen",
  ],
  third: [
    "沿右侧对准近角，测量进深",
    "Aim at the near right corner for depth",
    "右手前の角で奥行きを測る",
    "Tiefe an der vorderen rechten Ecke messen",
  ],
  level: [
    "请对准同一高度的地面。",
    "Keep all corners on the same level floor.",
    "同じ高さの床に合わせてください。",
    "Bleib mit allen Punkten auf derselben Bodenhöhe.",
  ],
  size: [
    "每条边需要在 1 到 15 米之间。",
    "Each side must be 1 to 15 m.",
    "各辺は1〜15 mにしてください。",
    "Jede Seite muss 1 bis 15 m lang sein.",
  ],
  angle: [
    "第三点应与前一条边成直角。",
    "Turn 90° at the second corner.",
    "2点目で直角に曲がってください。",
    "An der zweiten Ecke um 90° abbiegen.",
  ],
  ready: [
    "圆点已稳定，可标记地面角点。",
    "Hold still and mark the floor corner.",
    "端末を動かさず床の角を記録します。",
    "Handy ruhig halten und Ecke markieren.",
  ],
  mark: ["标记角点", "Mark corner", "角を記録", "Ecke setzen"],
  undo: ["撤销", "Undo", "戻す", "Zurück"],
  apply: ["使用尺寸", "Use size", "寸法を使う", "Übernehmen"],
};

type Scan = { corners: Point[]; samples: Point[]; aim?: Point; time?: number };
type Guide =
  | "loading"
  | "measureScan"
  | "measureSteady"
  | "measureCheck"
  | "ready"
  | NonNullable<FloorReading["error"]>;
type Display = { count: number; guide: Guide; w?: number; d?: number };

const steps = ["first", "second", "third"] as const;
const pins = [
  [12, 12],
  [80, 12],
  [80, 62],
  [12, 62],
];

// The camera and handset move at frame rate. Only guide text and whole cm
// go through React. Mark the inferred fourth corner with a dashed outline.
function draw(
  svg: SVGSVGElement,
  view: Parameters<typeof project>[0] | undefined,
  points: Point[],
  fixed: number
) {
  const positions = points.map((p) => view && project(view, p));
  for (let i = 0; i < 4; i++) {
    const a = positions[i];
    const b = positions[(i + 1) % 4];
    const line = svg.children[i];
    const pin = svg.children[4 + i];
    line.setAttribute("visibility", a && b ? "visible" : "hidden");
    pin.setAttribute(
      "visibility",
      a && (i < fixed || i === 3) ? "visible" : "hidden"
    );
    if (a) {
      pin.setAttribute("cx", a.x);
      pin.setAttribute("cy", a.y);
      if (b) {
        line.setAttribute("x1", a.x);
        line.setAttribute("y1", a.y);
        line.setAttribute("x2", b.x);
        line.setAttribute("y2", b.y);
      }
    }
  }
}

export default function RoomScan({
  onScan,
  onUnsupported,
}: {
  onScan: (room: { w: number; d: number }) => void;
  onUnsupported: () => void;
}) {
  const { locale, t } = useLocale();
  const column = { "zh-CN": 0, en: 1, ja: 2, "de-DE": 3 }[locale];
  const text = (key: keyof typeof copy) => copy[key][column];
  const [supported, setSupported] = useState(false);
  const [display, setDisplay] = useState<Display>();
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const camera = useRef<AbortController>();
  const scan = useRef<Scan>({ corners: [], samples: [] });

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

  function restart(corners: Point[] = []) {
    scan.current = { corners, samples: [] };
    const { w, d } = scanFloor(corners);
    setDisplay({
      count: corners.length,
      w,
      d,
      guide: d ? "measureCheck" : "measureScan",
    });
  }

  function close() {
    camera.current?.abort();
    camera.current = undefined;
    scan.current = { corners: [], samples: [] };
    setDisplay(undefined);
    button.current?.focus({ preventScroll: true });
  }

  function launch() {
    if (!supported || !root.current) return onUnsupported();
    if (camera.current) return;
    const controller = new AbortController();
    camera.current = controller;
    setDisplay({ count: 0, guide: "loading" });
    startMeasurement(
      root.current,
      controller.signal,
      (view, hit) => {
        const s = scan.current;
        const count = s.corners.length;
        const now = performance.now();
        if (s.time && now - s.time > 250) s.samples.length = 0;
        s.time = now;
        s.aim = count < 3 ? stableHit(s.samples, hit) : undefined;
        const point = count < 3 && (s.aim || hit);
        const points = point ? [...s.corners, point] : [...s.corners];
        const { error, w, d, fourth } = scanFloor(points);
        if (fourth) points.push(fourth);
        if (svg.current) draw(svg.current, view, points, count);
        if (count === 3) return;
        if (target.current) {
          const pos = view && point && project(view, point);
          target.current.style.left = pos ? pos.x : "50%";
          target.current.style.top = pos ? pos.y : "50%";
        }
        const guide = !hit
          ? "measureScan"
          : !s.aim
          ? "measureSteady"
          : error || "ready";
        setDisplay((prev) =>
          prev &&
          prev.count === count &&
          prev.guide === guide &&
          prev.w === w &&
          prev.d === d
            ? prev
            : { count, guide, w, d }
        );
      },
      () => restart(),
      (error) => {
        close();
        if (error) onUnsupported();
      }
    );
  }

  function confirm() {
    const s = scan.current;
    if (s.corners.length === 3) {
      const { w, d } = scanFloor(s.corners);
      if (w && d) {
        close();
        onScan({ w, d });
      }
      return;
    }
    if (!s.aim || !s.time || performance.now() - s.time > 250)
      return restart(s.corners);
    const next = [...s.corners, s.aim];
    if (!scanFloor(next).error) restart(next);
  }

  const review = display?.count === 3;
  const ready = display?.guide === "ready";
  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={launch}
        aria-haspopup="dialog"
        className={css.trigger}
      >
        <Icon name="cube" size={18} />
        {text("title")}
      </button>
      {supported &&
        createPortal(
          <div
            ref={root}
            role="dialog"
            aria-modal="true"
            aria-label={text("title")}
            aria-busy={display?.guide === "loading"}
            hidden={!display}
            className="ar-ruler"
            tabIndex={-1}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Escape") close();
              if (event.key !== "Tab") return;
              const buttons =
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:enabled"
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
            }}
          >
            {display && (
              <>
                <svg
                  className="ar-ruler-guide"
                  ref={svg}
                  aria-hidden="true"
                  stroke="#ffda28"
                  strokeWidth="3"
                >
                  {pins.map((_, i) => (
                    <line
                      key={i}
                      strokeDasharray={i >= 2 ? "8 6" : undefined}
                    />
                  ))}
                  {pins.map((_, i) => (
                    <circle
                      key={i}
                      cx="-20"
                      r="7"
                      fill={i === 3 ? "none" : "#ffda28"}
                      stroke="white"
                      strokeWidth="2"
                    />
                  ))}
                </svg>
                {!review && (
                  <div
                    ref={target}
                    aria-hidden="true"
                    className="ar-ruler-target"
                    data-ready={ready}
                  />
                )}
                <div className="ar-ruler-top">
                  <strong>
                    <Icon name="cube" />
                    {text("title")}
                  </strong>
                  <button type="button" onClick={close} aria-label={t("close")}>
                    <Icon name="close" />
                  </button>
                </div>
                <div className="ar-ruler-controls">
                  <div className={css.heading}>
                    <svg viewBox="0 0 92 74" width="70" aria-hidden="true">
                      <path
                        d="M12 12 H80 V62 H12Z"
                        fill="#eef4ff"
                        stroke="#819ac1"
                        strokeDasharray="5 3"
                        strokeWidth="2"
                      />
                      <path
                        d="M12 12H80V62"
                        strokeDasharray="118"
                        strokeDashoffset={
                          display.count >= 2
                            ? 0
                            : display.count === 1
                            ? 50
                            : 118
                        }
                        stroke="#0957c6"
                        strokeWidth="3"
                        fill="none"
                      />
                      {pins.slice(0, 3).map(([x, y], i) => (
                        <g key={i} data-done={i < display.count}>
                          <circle
                            cx={x}
                            cy={y}
                            r="11"
                            fill={
                              i < display.count
                                ? "#0957c6"
                                : i === display.count
                                ? "#ffda28"
                                : "#dae4f2"
                            }
                          />
                          <text
                            x={x}
                            y={y + 5}
                            fill={i < display.count ? "#fff" : "#101e33"}
                            textAnchor="middle"
                            fontSize="14"
                          >
                            {i + 1}
                          </text>
                        </g>
                      ))}
                    </svg>
                    <div>
                      <strong>
                        {review
                          ? t("fitWidth") + " × " + t("fitDepth")
                          : text(steps[display.count])}
                      </strong>
                      {display.w && (
                        <b>
                          ≈ {display.w} × {display.d || "…"} cm
                        </b>
                      )}
                    </div>
                  </div>
                  <p role="status">
                    {display.guide === "loading" ||
                    display.guide === "measureScan" ||
                    display.guide === "measureSteady" ||
                    display.guide === "measureCheck"
                      ? t(display.guide)
                      : text(display.guide)}
                  </p>
                  <div className="ar-ruler-actions">
                    {display.count > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => restart()}
                          aria-label={t("measureReset")}
                          title={t("measureReset")}
                        >
                          <Icon name="reset" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            restart(scan.current.corners.slice(0, -1))
                          }
                        >
                          {text("undo")}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={!ready && !review}
                      onClick={confirm}
                    >
                      {review ? (
                        <Icon name="check" />
                      ) : (
                        <span>{display.count + 1}</span>
                      )}
                      {text(review ? "apply" : "mark")}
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
