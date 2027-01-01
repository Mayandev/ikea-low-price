/* eslint-disable @next/next/no-img-element */
import { useState, useEffect, useRef, PointerEvent as Touch } from "react";
import { preloadMeshes } from "./sceneAssets";
import { useRouter } from "next/router";
import { Size } from "@/fit";
import { useLocale } from "@/i18n";
import { Placement, fitsAt, sampleRoom } from "@/studioRoom";
import { studioText } from "@/studioText";
import { analyzeRoom, RoomAnalysis } from "@/studioVision";
import type { createStudio } from "@/studioRenderer";
import css from "@/styles/studio.module.css";
import motion from "@/styles/studioPlacement.module.css";
import { Icon } from "./Icon";

export type Photo = RoomAnalysis & { url: string; aspect: number };
export async function readPhoto(file: File): Promise<Photo> {
  if (
    file.size > 20 * 1024 * 1024 ||
    !/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type)
  )
    throw Error();
  const source = new Image();
  const local = URL.createObjectURL(file);
  try {
    source.src = local;
    await source.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      1800 / Math.max(source.naturalWidth, source.naturalHeight)
    );
    canvas.width = Math.round(source.naturalWidth * scale);
    canvas.height = Math.round(source.naturalHeight * scale);
    if (!canvas.width || !canvas.height) throw Error();
    const c = canvas.getContext("2d");
    if (!c) throw Error();
    c.fillStyle = "white";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(source, 0, 0, canvas.width, canvas.height);
    return {
      ...analyzeRoom(canvas),
      url: canvas.toDataURL("image/jpeg", 0.9),
      aspect: canvas.width / canvas.height,
    };
  } finally {
    URL.revokeObjectURL(local);
  }
}
export function pieceImage(model: string) {
  return "/studio/pieces/" + model + ".webp";
}
type SceneProps = { room: Size; layout: Placement[] };
type Camera = ReturnType<typeof createStudio>;
export function Model({
  room,
  layout,
  fail,
  active,
}: { fail: () => void; active: boolean } & SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Camera>();
  const [started, start] = useState(false);
  const { isReady } = useRouter();
  useEffect(() => {
    // Allow the selected country and any shared arrangement to settle. A
    // visitor opening a link should not fetch models from two markets.
    if (!active || !isReady || started) return;
    if (!window.WebGL2RenderingContext) {
      fail();
      return;
    }
    const frame = requestAnimationFrame(() => start(true));
    return () => cancelAnimationFrame(frame);
  }, [active, isReady, started, fail]);
  useEffect(() => {
    if (started && active && !scene)
      return preloadMeshes(
        layout.map((p) => "/ar/models/" + p.piece.model + ".glb")
      );
  }, [started, scene, active, layout]);
  const [ready, setReady] = useState(false);
  const [firstFrame, showStage] = useState(false);
  const rendered = useRef<Placement[]>();
  const { locale, t } = useLocale();
  const text = studioText(locale);
  useEffect(() => {
    if (!started) return;
    let disposed = false;
    let view: Camera | undefined;
    import("@/studioRenderer")
      .then(({ createStudio }) => {
        if (disposed || !canvas.current) return;
        view = createStudio(canvas.current, room, room === sampleRoom, fail);
        rendered.current = undefined;
        setScene(view);
      })
      .catch(() => {
        if (!disposed) fail();
      });
    return () => {
      disposed = true;
      view?.dispose();
    };
  }, [started, room, fail]);
  useEffect(() => {
    // Keep the current lens and scene when exploring the plan. Only redraw
    // edited placements when the canvas is visible again.
    if (!scene || !active || rendered.current === layout) return;
    rendered.current = layout;
    const timer = window.setTimeout(() => setReady(false), 180);
    scene.update(layout, () => {
      window.clearTimeout(timer);
      showStage(true);
      setReady(true);
    });
    return () => window.clearTimeout(timer);
  }, [scene, layout, active]);
  return (
    <>
      {!firstFrame && active && layout.length > 0 && (
        <div className={css.initialPieces} aria-hidden="true">
          {layout.map(({ piece }) => (
            <img
              key={piece.product.id}
              src={"/thumb/pieces/" + piece.model + ".webp"}
              alt=""
              decoding="async"
            />
          ))}
        </div>
      )}
      <canvas
        ref={canvas}
        data-started={firstFrame}
        className={css.model}
        aria-label={t("roomStudio")}
      />
      <div className={css.guide} data-busy={!ready} role="status">
        <Icon name="orbit" size={17} />
        {ready ? text("orbit") : t("loading")}
      </div>
      <button
        className={css.corner}
        tabIndex={active ? 0 : -1}
        aria-label={text("reset")}
        onClick={() => scene?.reset()}
      >
        <Icon name="reset" />
      </button>
    </>
  );
}

type Delta = { x: number; y: number };
const arrowKeys = "ArrowUp ArrowDown ArrowLeft ArrowRight";
function nudge(e: React.KeyboardEvent): Delta | undefined {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const step = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case "ArrowUp":
      return { x: 0, y: -step };
    case "ArrowDown":
      return { x: 0, y: step };
    case "ArrowLeft":
      return { x: -step, y: 0 };
    case "ArrowRight":
      return { x: step, y: 0 };
  }
}

function useDrag() {
  const drag = useRef<{ x: number; y: number; id: number }>();
  function start(e: Touch, x: number, y: number) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return false;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX - x, y: e.clientY - y };
    return true;
  }
  function point(e: Touch): Delta | undefined {
    if (
      !drag.current ||
      drag.current.id !== e.pointerId ||
      !e.currentTarget.hasPointerCapture(e.pointerId)
    )
      return;
    return { x: e.clientX - drag.current.x, y: e.clientY - drag.current.y };
  }
  function end(e: Touch) {
    if (drag.current?.id === e.pointerId) drag.current = undefined;
  }
  return {
    start,
    point,
    events: {
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
    },
  };
}

function Grip() {
  return (
    <span className={motion.grip} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 12h18M12 3v18M6 9l-3 3 3 3m12-6 3 3-3 3M9 6l3-3 3 3M9 18l3 3 3-3" />
      </svg>
    </span>
  );
}
const clamp = (val: number, low: number, high: number) =>
  Math.max(low, Math.min(high, val));
function useFrame(aspect: number) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(
        Math.min(entry.contentRect.width, entry.contentRect.height * aspect)
      )
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [aspect]);
  return { frame, width, height: width / aspect };
}

export function Floor({
  room,
  layout,
  change,
  reset,
}: SceneProps & { change: (next: Placement[]) => void; reset: () => void }) {
  const { locale } = useLocale();
  const text = studioText(locale);
  const { frame, width, height } = useFrame(room.w / room.d);
  const [selected, select] = useState(0);
  const [error, warn] = useState(false);
  const drag = useDrag();
  const faces = useRef<(HTMLSpanElement | null)[]>([]);
  const turn = useRef<Animation>();
  const [keyboard, setKeyboard] = useState(false);
  function replace(i: number, next: Placement) {
    const ok = fitsAt(room, next, layout);
    warn(!ok);
    if (ok) {
      turn.current?.cancel();
      change(layout.map((p, j) => (j === i ? next : p)));
    }
    return ok;
  }
  function rotate(i: number) {
    const p = layout[i];
    const face = faces.current[i];
    const next = { ...p, w: p.d, d: p.w, turn: (p.turn + 1) % 4 };
    let start = -p.turn * 90;
    // A second tap can arrive before a previous quarter turn settles.
    // Continue from the visible angle, unwrapped in the same direction.
    if (face && turn.current?.playState === "running") {
      const pose = new DOMMatrix(getComputedStyle(face).transform);
      const angle = (Math.atan2(pose.b, pose.a) * 180) / Math.PI;
      const remaining = (angle - start + 360) % 360;
      if (remaining < 180) start += remaining;
    }
    if (
      !replace(i, next) ||
      !face?.animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    // The hit box is always the final size. Pivot the artwork about its
    // centre, including on turn 3 → 0. Skip sweeping through nearby objects.
    const diagonal = Math.hypot(p.w, p.d);
    const clear = fitsAt(room, { ...p, w: diagonal, d: diagonal }, layout);
    turn.current = face.animate(
      clear
        ? [start, -(p.turn + 1) * 90].map((degrees) => ({
            transform: "rotate(" + degrees + "deg)",
          }))
        : [{ opacity: 0.55 }, { opacity: 1 }],
      { duration: clear ? 210 : 130, easing: "cubic-bezier(.22,.8,.3,1)" }
    );
  }
  const active = layout[selected];
  return (
    <div className={css.planView}>
      <div className={css.frame} ref={frame}>
        <div
          className={css.plot}
          style={{
            width,
            height,
            backgroundSize:
              (width * 20) / room.w + "px " + (height * 20) / room.d + "px",
          }}
        >
          <b>{room.w} cm</b>
          <b>{room.d} cm</b>
          {layout.map((p, i) => {
            const size = p.piece.product.size!;
            return (
              <button
                key={p.piece.model}
                type="button"
                className={css.footprint + " " + motion.tile}
                aria-label={p.piece.product.name}
                aria-pressed={selected === i}
                aria-keyshortcuts={arrowKeys + " R"}
                data-blocked={selected === i && error}
                style={{
                  width: (p.w * width) / room.w,
                  height: (p.d * height) / room.d,
                  left: (p.x * width) / room.w,
                  top: (p.z * height) / room.d,
                }}
                {...drag.events}
                onFocus={(e) => {
                  select(i);
                  warn(false);
                  setKeyboard(e.currentTarget.matches(":focus-visible"));
                }}
                onClick={() => select(i)}
                onPointerDown={(e) => {
                  if (
                    !drag.start(
                      e,
                      (p.x * width) / room.w,
                      (p.z * height) / room.d
                    )
                  )
                    return;
                  turn.current?.cancel();
                  select(i);
                  setKeyboard(false);
                  warn(false);
                }}
                onPointerMove={(e) => {
                  const pt = drag.point(e);
                  if (!pt || !width) return;
                  replace(i, {
                    ...p,
                    x: clamp(
                      Math.round((pt.x / width) * room.w),
                      p.w / 2,
                      room.w - p.w / 2
                    ),
                    z: clamp(
                      Math.round((pt.y / height) * room.d),
                      p.d / 2,
                      room.d - p.d / 2
                    ),
                  });
                }}
                onKeyDown={(e) => {
                  const delta = nudge(e);
                  const spin =
                    !e.ctrlKey &&
                    !e.metaKey &&
                    !e.altKey &&
                    e.key.toLowerCase() === "r";
                  if (!delta && !spin) return;
                  e.preventDefault();
                  select(i);
                  setKeyboard(true);
                  if (delta)
                    replace(i, { ...p, x: p.x + delta.x, z: p.z + delta.y });
                  else if (!e.repeat) rotate(i);
                }}
              >
                <span
                  className={motion.face}
                  ref={(el) => {
                    faces.current[i] = el;
                  }}
                  style={{
                    transform: "rotate(" + -p.turn * 90 + "deg)",
                    width: (width * size.w) / room.w,
                    height: (height * size.d) / room.d,
                  }}
                >
                  <img
                    src={pieceImage(p.piece.model)}
                    draggable={false}
                    alt=""
                  />
                  <i />
                  <Grip />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {active && (
        <div className={css.floorTools}>
          <span role="status" className={error ? motion.warning : undefined}>
            {error ? (
              text("clash")
            ) : keyboard ? (
              <>
                ↔ {active.x} · ↕ {active.z} cm · {active.turn * 90}°
              </>
            ) : (
              text("move")
            )}
          </span>
          <button type="button" onClick={() => rotate(selected)}>
            {text("rotate")}
          </button>
        </div>
      )}
      <button
        className={css.corner}
        onClick={() => {
          turn.current?.cancel();
          setKeyboard(false);
          warn(false);
          reset();
        }}
        aria-label={text("reset")}
      >
        <Icon name="reset" />
      </button>
    </div>
  );
}

export type PhotoEdits = { scale: number; moved: Record<string, Delta> };
export function Montage({
  photo,
  edits = { scale: 100, moved: {} },
  change,
  layout,
  remove,
}: {
  photo: Photo;
  edits?: PhotoEdits;
  change: (next?: PhotoEdits) => void;
  layout: Placement[];
  remove: () => void;
}) {
  const { locale } = useLocale();
  const text = studioText(locale);
  const { scale, moved } = edits;
  const [selected, select] = useState<string>();
  const { frame, width, height } = useFrame(photo.aspect);
  const drag = useDrag();
  // The photo is never treated as metric. The relative furniture sizes use
  // the same projection as our cutouts, independently of the 3D floor plan.
  const pieces = layout.map(({ piece }) => {
    const { w, d, h } = piece.product.size!;
    const angle = (clamp(22 - (9 * h) / 100, 7, 19) * Math.PI) / 180;
    return {
      piece,
      w: w * 0.94 + d * 0.342,
      h: h * Math.cos(angle) + (w * 0.342 + d * 0.94) * Math.sin(angle),
    };
  });
  const total = pieces.reduce((s, p) => s + p.w, 0);
  const factor =
    (Math.min(
      (width * 0.78) / total,
      (height * 0.57) / Math.max(1, ...pieces.map((p) => p.h))
    ) *
      scale) /
    100;
  function position(id: string, x: number, y: number, w: number, h: number) {
    if (!width || !height) return;
    const point = {
      x: clamp(x, w / 2, width - w / 2) / width,
      y: clamp(y, h, height) / height,
    };
    change({ scale, moved: { ...moved, [id]: point } });
  }
  let left = clamp(
    photo.centerX * width - (total * factor) / 2,
    width * 0.03,
    width * 0.97 - total * factor
  );
  return (
    <div className={css.montage}>
      <div className={css.frame} ref={frame}>
        <div
          style={{
            width,
            height,
            position: "relative",
            overflow: "hidden",
            isolation: "isolate",
          }}
          onPointerDown={(e) => {
            if (e.target instanceof HTMLImageElement) select(undefined);
          }}
        >
          <img
            draggable={false}
            alt=""
            src={photo.url}
            width={width}
            height={height}
          />
          {(pieces.length === 3
            ? [pieces[2], pieces[0], pieces[1]]
            : pieces
          ).map(({ piece, w, h }) => {
            const id = piece.model,
              px = Math.min(width, w * factor),
              py = Math.min(height, h * factor);
            const x = clamp(
              moved[id] ? moved[id].x * width : left + px / 2,
              px / 2,
              width - px / 2
            );
            const y = clamp(
              moved[id]
                ? moved[id].y * height
                : photo.groundY * height +
                    (piece === pieces[0].piece
                      ? 0
                      : piece === pieces[1]?.piece
                      ? height * 0.035
                      : -height * 0.05),
              py,
              height
            );
            left += px;
            return (
              <button
                key={id}
                type="button"
                className={css.cutout + " " + motion.photo}
                title={piece.product.name}
                aria-label={piece.product.name}
                aria-pressed={selected === id}
                aria-keyshortcuts={arrowKeys}
                style={{
                  width: px,
                  height: py,
                  left: x,
                  top: y,
                  zIndex:
                    selected === id ? Math.ceil(height) + 1 : Math.round(y),
                }}
                {...drag.events}
                onFocus={() => select(id)}
                onClick={() => select(id)}
                onPointerDown={(e) => {
                  if (drag.start(e, x, y)) select(id);
                }}
                onPointerMove={(e) => {
                  const pt = drag.point(e);
                  if (pt) position(id, pt.x, pt.y, px, py);
                }}
                onKeyDown={(e) => {
                  const delta = nudge(e);
                  if (!delta) return;
                  e.preventDefault();
                  select(id);
                  position(id, x + delta.x, y + delta.y, px, py);
                }}
              >
                <img src={pieceImage(id)} draggable={false} alt="" />
                <Grip />
              </button>
            );
          })}
        </div>
      </div>
      <div className={css.photoTools}>
        <label>
          {text("scale")}{" "}
          <input
            type="range"
            value={scale}
            min="45"
            max="140"
            onChange={(e) => change({ moved, scale: +e.target.value })}
          />
        </label>
        <button
          onClick={() => {
            select(undefined);
            change();
          }}
          aria-label={text("reset")}
        >
          <Icon name="reset" size={18} />
        </button>
        <button onClick={remove}>{text("remove")}</button>
      </div>
    </div>
  );
}
