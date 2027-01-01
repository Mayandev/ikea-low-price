/* eslint-disable @next/next/no-img-element */
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { event } from "@/utils/ga";
import { Icon } from "./Icon";
import css from "@/styles/share.module.css";
import { qr } from "./qr";

export type ShareItems = {
  rows: { name: string; price: string; render?: string; ticket: boolean }[];
  total: string;
};
export default function ShareDialog({
  title,
  image,
  link,
  kind,
  items,
  close,
}: {
  title: string;
  image: string;
  link: string;
  kind: "product" | "collection" | "room";
  items?: ShareItems;
  close: () => void;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<"copied" | "manual">();
  const [error, failed] = useState(false);
  const [poster, setPoster] = useState("");
  const [posterFailed, noPoster] = useState(false);
  const code = useMemo(() => qr(link), [link]);
  const input = useRef<HTMLInputElement>(null);
  const caption = t("shareCurrent");
  const canShare = typeof navigator.share === "function";

  useEffect(() => {
    const panel = dialog.current! as HTMLDialogElement & {
      showModal(): void;
      close(): void;
    };
    panel.addEventListener("cancel", close);
    panel.showModal();
    return () => {
      panel.removeEventListener("cancel", close);
      panel.close();
    };
  }, [close]);
  useEffect(() => {
    if (!items) return;
    let dead = false;
    let url = "";
    import("./sharePoster")
      .then(({ sharePoster }) => sharePoster(title, link, items, caption))
      .then((blob) => {
        if (!dead) {
          url = URL.createObjectURL(blob);
          setPoster(url);
        }
      })
      .catch(() => {
        if (!dead) noPoster(true);
      });
    return () => {
      dead = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [items, title, link, caption]);

  const report = (method: "copy" | "native" | "download") =>
    event("share", { method, content_type: kind });
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("copied");
      report("copy");
    } catch {
      setStatus("manual");
      input.current?.select();
    }
  }
  async function share() {
    try {
      await navigator.share({ title, text: title, url: link });
      report("native");
      close();
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setStatus("manual");
        input.current?.select();
      }
    }
  }

  // Keep this outside page-specific forms and their inherited control styles.
  return createPortal(
    <dialog
      className={css.dialog}
      ref={dialog}
      aria-labelledby="share-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className={css.content}>
        <div className={css.top}>
          <h2 id="share-heading">{t(items ? "shareSet" : "share")}</h2>
          <button type="button" onClick={close} aria-label={t("close")}>
            <Icon name="close" />
          </button>
        </div>
        {items ? (
          <div className={css.set}>
            {items.rows
              .filter((row) => row.render)
              .map(({ render, name }) => (
                <img key={render} src={render} alt={name} />
              ))}
          </div>
        ) : (
          !error && (
            <img
              className={css.image}
              src={image}
              onError={() => failed(true)}
              alt={title}
              referrerPolicy="no-referrer"
            />
          )
        )}
        <div className={css.meta}>
          <div>
            <strong>{title}</strong>
            {items && <p>{items.rows.map(({ name }) => name).join(" · ")}</p>}
            <p>{t(items ? "sharePrivacy" : "shareHint")}</p>
          </div>
          <svg
            viewBox={code.viewBox}
            shapeRendering="crispEdges"
            role="img"
            aria-label={t("shareHint")}
          >
            <path fill="#101e33" d={code.path} />
          </svg>
        </div>
        <div className={css.link}>
          <input
            readOnly
            aria-label={t("shareLink")}
            value={link}
            ref={input}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" onClick={copy} aria-live="polite">
            <Icon name={status === "copied" ? "check" : "link"} size={17} />
            {t(status === "copied" ? "arCopied" : "shareCopy")}
          </button>
        </div>
        {status === "manual" && <p role="status">{t("shareManual")}</p>}
        {(canShare || (items && !posterFailed)) && (
          <div className={css.tools}>
            {items &&
              !posterFailed &&
              (poster ? (
                <a
                  href={poster}
                  download="FurniRadar.jpg"
                  onClick={() => report("download")}
                >
                  <Icon name="download" size={17} />
                  {t("saveCard")}
                </a>
              ) : (
                <span aria-live="polite">{t("loading")}</span>
              ))}
            {canShare && (
              <button type="button" onClick={share}>
                <Icon name="share" size={17} />
                {t("sendCard")}
              </button>
            )}
          </div>
        )}
      </div>
    </dialog>,
    document.querySelector(".world") || document.body
  );
}
