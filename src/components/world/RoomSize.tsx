import { useRef, useEffect, useState } from "react";
import { Size, axes } from "@/fit";
import { useLocale } from "@/i18n";
import { readRoom, validRoom } from "@/studioRoom";
import { studioText } from "@/studioText";
import css from "@/styles/studio.module.css";
import { Icon } from "./Icon";

export type RoomInput = { size: Size; source?: "unsupported" | "scan" };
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
      <p>{text("android")}</p>
      <p>{text("ios")}</p>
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
