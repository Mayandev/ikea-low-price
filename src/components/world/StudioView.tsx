/* eslint-disable @next/next/no-img-element */
import { useState, useEffect, useRef, PointerEvent as Touch } from "react";
import { Size } from "@/fit";
import { useLocale } from "@/i18n";
import { Placement, fitsAt, sampleRoom } from "@/studioRoom";
import { studioText } from "@/studioText";
import { analyzeRoom, RoomAnalysis } from "@/studioVision";
import type { createStudio } from "@/studioRenderer";
import css from "@/styles/studio.module.css";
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
}: { fail: () => void } & SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Camera>();
  const [ready, setReady] = useState(false);
  const { locale, t } = useLocale();
  const text = studioText(locale);
  useEffect(() => {
    let disposed = false;
    let view: Camera | undefined;
    import("@/studioRenderer")
      .then(({ createStudio }) => {
        if (disposed || !canvas.current) return;
        view = createStudio(canvas.current, room, room === sampleRoom, fail);
        setScene(view);
      })
      .catch(() => {
        if (!disposed) fail();
      });
    return () => {
      disposed = true;
      view?.dispose();
    };
  }, [room, fail]);
  useEffect(() => {
    if (!scene) return;
    setReady(false);
    scene.update(layout, () => setReady(true));
  }, [scene, layout]);
  return (
    <>
      <canvas ref={canvas} className={css.model} aria-label={t("roomStudio")} />
      <div className={css.guide}>
        <Icon name="orbit" size={17} />
        {ready ? text("orbit") : t("loading")}
      </div>
      <button
        className={css.corner}
        aria-label={text("reset")}
        onClick={() => scene?.reset()}
      >
        <Icon name="reset" />
      </button>
    </>
  );
}

type Delta = { x: number; y: number };
function useDrag() {
  const drag = useRef<{ x: number; y: number; id: number }>();
  function start(e: Touch, x: number, y: number) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX - x, y: e.clientY - y };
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
  return { start, point };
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
  function replace(i: number, next: Placement) {
    const ok = fitsAt(room, next, layout);
    warn(!ok);
    if (ok) change(layout.map((p, j) => (j === i ? next : p)));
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
                className={css.footprint}
                aria-label={p.piece.product.name}
                aria-pressed={selected === i}
                style={{
                  width: (p.w * width) / room.w,
                  height: (p.d * height) / room.d,
                  left: (p.x * width) / room.w,
                  top: (p.z * height) / room.d,
                }}
                onClick={() => select(i)}
                onPointerDown={(e) => {
                  select(i);
                  warn(false);
                  drag.start(
                    e,
                    (p.x * width) / room.w,
                    (p.z * height) / room.d
                  );
                }}
                onPointerMove={(e) => {
                  const pt = drag.point(e);
                  if (!pt) return;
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
                  const delta: Record<string, number[]> = {
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                  };
                  if (!delta[e.key]) return;
                  e.preventDefault();
                  select(i);
                  const [dx, dz] = delta[e.key];
                  replace(i, { ...p, x: p.x + dx, z: p.z + dz });
                }}
              >
                <img
                  src={pieceImage(p.piece.model)}
                  draggable={false}
                  alt=""
                  style={{
                    transform: "rotate(" + -p.turn * 90 + "deg)",
                    width: ((width * size.w) / room.w) * 0.88,
                    height: ((height * size.d) / room.d) * 0.88,
                  }}
                />
                <i style={{ transform: "rotate(" + -p.turn * 90 + "deg)" }} />
              </button>
            );
          })}
        </div>
      </div>
      {active && (
        <div className={css.floorTools}>
          <span role="status">{error ? text("clash") : text("move")}</span>
          <button
            onClick={() =>
              replace(selected, {
                ...active,
                w: active.d,
                d: active.w,
                turn: (active.turn + 1) % 4,
              })
            }
          >
            {text("rotate")}
          </button>
        </div>
      )}
      <button
        className={css.corner}
        onClick={() => {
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

export function Montage({
  photo,
  layout,
  remove,
}: {
  photo: Photo;
  layout: Placement[];
  remove: () => void;
}) {
  const { locale } = useLocale();
  const text = studioText(locale);
  const [scale, resize] = useState(100);
  const [moved, move] = useState<Record<string, Delta>>({});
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
  let left = clamp(
    photo.centerX * width - (total * factor) / 2,
    width * 0.03,
    width * 0.97 - total * factor
  );
  return (
    <div className={css.montage}>
      <div className={css.frame} ref={frame}>
        <div
          style={{ width, height, position: "relative", overflow: "hidden" }}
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
              px = w * factor,
              py = h * factor;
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
                className={css.cutout}
                title={piece.product.name}
                aria-label={piece.product.name}
                style={{ width: px, left: x, top: y }}
                onPointerDown={(e) => drag.start(e, x, y)}
                onPointerMove={(e) => {
                  const pt = drag.point(e);
                  if (pt)
                    move({
                      ...moved,
                      [id]: {
                        x: clamp(pt.x / width, 0, 1),
                        y: clamp(pt.y / height, 0, 1),
                      },
                    });
                }}
              >
                <img src={pieceImage(id)} draggable={false} alt="" />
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
            onChange={(e) => resize(+e.target.value)}
          />
        </label>
        <button
          onClick={() => {
            resize(100);
            move({});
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
