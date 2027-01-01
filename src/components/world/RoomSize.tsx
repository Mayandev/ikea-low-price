import { useRef, useEffect, useState } from "react";
import { Size, axes } from "@/fit";
import { useLocale } from "@/i18n";
import { readRoom, validRoom } from "@/studioRoom";
import { studioText } from "@/studioText";
import css from "@/styles/studio.module.css";
import { Icon } from "./Icon";

export type RoomInput = { size: Size; source?: "unsupported" | "scan" };

function RoomPreview({ size }: { size: Size }) {
  const { locale } = useLocale();
  const { w, d } = size;
  const floor = validRoom({ w, d, h: 100 });
  const h = validRoom(size) ? size.h : 0;
  // Project each unit square onto the same isometric axes. Keep a fixed
  // viewport while editing, including floor scans with no height yet.
  const scale = Math.min(104 / (0.87 * (w + d)), 68 / (0.38 * (w + d) + h));
  const u = [0.87 * w * scale, 0.38 * w * scale];
  const v = [-0.87 * d * scale, 0.38 * d * scale];
  const up = [0, -h * scale];
  const x = 60 - (u[0] + v[0]) / 2;
  const y = 40 - (u[1] + v[1] + up[1]) / 2;
  function face(a: number[], b: number[], fill: string) {
    return (
      <rect
        width="1"
        height="1"
        vectorEffect="non-scaling-stroke"
        fill={fill}
        style={{ transform: "matrix(" + [...a, ...b, x, y].join(",") + ")" }}
      />
    );
  }
  return (
    <div className={css.summary}>
      <svg
        aria-hidden="true"
        viewBox="0 0 120 80"
        stroke="#4b74ad"
        strokeWidth="1.3"
        strokeLinejoin="round"
      >
        {floor && h > 0 && face(v, up, "#d8e8ff")}
        {floor && h > 0 && face(u, up, "#bad4fa")}
        {floor && face(u, v, "#fff")}
      </svg>
      <div>
        {studioText(locale)("area")}
        <strong>
          {floor
            ? ((w * d) / 10000).toLocaleString(locale, {
                maximumFractionDigits: 2,
              })
            : "—"}{" "}
          m²
        </strong>
      </div>
    </div>
  );
}

export default function RoomSize({
  input,
  apply,
  close,
}: {
  input: RoomInput;
  apply: (size: Size, scan: boolean) => void;
  close: () => void;
}) {
  const { t, locale } = useLocale();
  const text = studioText(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [scan, review] = useState(input.source === "scan");
  const [error, invalid] = useState(false);
  const [size, edit] = useState(input.size);
  useEffect(() => {
    const node = dialog.current! as HTMLDialogElement & {
      showModal: () => void;
      close: () => void;
    };
    node.addEventListener("cancel", close);
    node.showModal();
    return () => {
      node.removeEventListener("cancel", close);
      node.close();
    };
  }, [close]);
  async function load(f: File) {
    try {
      const room =
        f.size <= 5 * 1024 * 1024 && readRoom(JSON.parse(await f.text()));
      if (!room) throw Error();
      edit(room);
      review(true);
      invalid(false);
    } catch {
      invalid(true);
    }
  }
  return (
    <dialog className={css.dialog} ref={dialog} aria-labelledby="size-title">
      <div className={css.row}>
        <h2 id="size-title">{text("room")} · cm</h2>
        <button aria-label={t("close")} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {input.source === "unsupported" && !scan && (
        <p role="status">{text("unsupported")}</p>
      )}
      {scan && <p role="status">{text("review")}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (validRoom(size) && !error) apply(size, scan);
        }}
      >
        <RoomPreview size={size} />
        <div className={css.fields}>
          {axes.map((axis) => (
            <label key={axis}>
              {text(axis === "w" ? "width" : axis === "d" ? "depth" : "height")}
              <input
                type="number"
                inputMode="numeric"
                min={100}
                max={axis === "h" ? 600 : 1500}
                value={size[axis] || ""}
                required
                onChange={(e) => {
                  edit({ ...size, [axis]: +e.target.value });
                  invalid(false);
                }}
              />
            </label>
          ))}
        </div>
        <small>{text("sizeHelp")}</small>
        <button className={css.primary} disabled={!validRoom(size) || error}>
          {text("apply")}
        </button>
      </form>
      <details open={input.source === "unsupported" && !scan}>
        <summary>{text("scanHelp")}</summary>
        <p>{text("android")}</p>
        <p>{text("ios")}</p>
      </details>
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) load(f);
        }}
      />
      <button className={css.pill} onClick={() => file.current?.click()}>
        <Icon name="upload" size={17} />
        {text("import")}
      </button>
      {error && <p role="alert">{text("failed")}</p>}
      <small>{text("privacy")}</small>
    </dialog>
  );
}
