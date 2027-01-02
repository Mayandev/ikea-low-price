/* eslint-disable @next/next/no-img-element */
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { siteUrl } from "@/const";
import { event } from "@/utils/ga";
import { primaryChannels, ShareChannel, shareTargets } from "@/shareTargets";
import type { Market } from "@/world";
import { Icon } from "./Icon";
import css from "@/styles/share.module.css";
import { qr } from "./qr";
import { shareIcons } from "./shareIcons";

export type ShareKind = "product" | "collection" | "room" | "plan";
export type ShareItems = {
  rows: { name: string; price: string; render?: string; ticket: boolean }[];
  total: string;
};

type ImageChannel = "instagram" | "xiaohongshu";
type InlineChannel = ImageChannel | "wechat";

export default function ShareDialog({
  market,
  title,
  image,
  link,
  kind,
  items,
  close,
}: {
  market: Market;
  title: string;
  image: string;
  link: string;
  kind: ShareKind;
  items?: ShareItems;
  close: () => void;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const moreChannels = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"copied" | "manual">();
  const [error, failed] = useState(false);
  const [poster, setPoster] = useState("");
  const [posterFailed, noPoster] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<InlineChannel>();
  const showCode = selected === "wechat";
  const imageChannel = selected && selected !== "wechat" ? selected : undefined;
  const code = useMemo(() => (showCode ? qr(link) : null), [link, showCode]);
  const caption = t("shareCurrent");
  const data = { title, text: title, url: link };
  const canShare =
    typeof navigator.share === "function" &&
    (!navigator.canShare || navigator.canShare(data));
  const primary = primaryChannels[market];
  const labels: Record<ShareChannel, string> = {
    whatsapp: "WhatsApp",
    facebook: "Facebook",
    instagram: "Instagram",
    pinterest: "Pinterest",
    x: "X",
    reddit: "Reddit",
    telegram: "Telegram",
    line: "LINE",
    wechat: t("wechat"),
    xiaohongshu: t("xiaohongshu"),
    weibo: t("weibo"),
    qq: "QQ",
  };
  const other = (Object.keys(labels) as ShareChannel[]).filter(
    (channel) => !primary.includes(channel)
  );
  const targets = shareTargets(link, title, image);
  const customPlan = kind === "plan" && link.includes("#plan:");
  const pictures = items?.rows.filter((row) => row.render);
  const preview = image.startsWith(siteUrl + "/")
    ? image.slice(siteUrl.length)
    : image;
  const media = items ? poster : preview;
  const unavailable = items ? posterFailed : error;
  const localMedia = !!items || preview.startsWith("/");
  const showMedia = (items || imageChannel) && !unavailable;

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

  const report = (method: ShareChannel | "copy" | "native" | "download") =>
    event("share", { method, content_type: kind });
  function manualCopy() {
    setStatus("manual");
    input.current?.focus();
    input.current?.select();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("copied");
      report("copy");
    } catch {
      manualCopy();
    }
  }
  async function share() {
    try {
      await navigator.share(data);
      report("native");
      close();
    } catch (e) {
      if ((e as Error).name !== "AbortError") manualCopy();
    }
  }

  async function selectChannel(
    channel: InlineChannel,
    trigger: HTMLButtonElement
  ) {
    if (selected === channel) {
      setSelected(undefined);
      return;
    }
    setSelected(channel);
    report(channel);
    // Image-first apps use the OS picker. Keep save/copy instructions visible
    // when file sharing isn't available or the user dismisses the picker.
    if (
      channel === "wechat" ||
      !localMedia ||
      !media ||
      unavailable ||
      !navigator.share ||
      !navigator.canShare
    )
      return;
    try {
      const result = await fetch(media);
      if (!result.ok) return;
      const blob = await result.blob();
      if (
        blob.type !== "image/jpeg" ||
        !trigger.isConnected ||
        trigger.getAttribute("aria-expanded") !== "true"
      )
        return;
      const files = [new File([blob], "FurniRadar.jpg", { type: blob.type })];
      if (!navigator.canShare({ files })) return;
      await navigator.share({ files });
      close();
    } catch {
      // Saving the image and copying the link remain available.
    }
  }
  function renderChannel(channel: ShareChannel) {
    const { color, path } = shareIcons[channel];
    const content = (
      <>
        <svg
          className={channel === "xiaohongshu" ? css.rednote : undefined}
          width="29"
          height="29"
          viewBox="0 0 24 24"
          fill={color}
          aria-hidden="true"
        >
          <path d={path} />
        </svg>
        {labels[channel]}
      </>
    );
    return channel === "wechat" ||
      channel === "instagram" ||
      channel === "xiaohongshu" ? (
      <button
        key={channel}
        type="button"
        aria-expanded={channel === selected}
        aria-controls={channel === selected ? "share-instructions" : undefined}
        onClick={(e) => selectChannel(channel, e.currentTarget)}
      >
        {content}
      </button>
    ) : (
      <a
        key={channel}
        href={targets[channel]}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => report(channel)}
      >
        {content}
      </a>
    );
  }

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
          <h2 id="share-heading">
            {t(kind === "room" || kind === "plan" ? "shareSet" : "share")}
          </h2>
          <button type="button" onClick={close} aria-label={t("close")}>
            <Icon name="close" />
          </button>
        </div>
        <div className={css.meta}>
          {pictures?.length ? (
            <div className={css.set}>
              {pictures.map(({ render, name }, i) => (
                <img key={i} src={render} alt={name} />
              ))}
            </div>
          ) : (
            !error && (
              <img
                className={css.image}
                src={preview}
                onError={() => failed(true)}
                alt=""
                referrerPolicy="no-referrer"
              />
            )
          )}
          <div>
            <strong>{title}</strong>
            <p>
              {items
                ? items.rows.map(({ name }) => name).join(" · ")
                : new URL(link).hostname}
            </p>
          </div>
        </div>
        {(kind === "room" || customPlan) && (
          <p className={css.notice}>
            {t(customPlan ? "sharePlanNotice" : "sharePrivacy")}
          </p>
        )}
        <div className={css.platforms}>
          <div className={css.channels}>{primary.map(renderChannel)}</div>
          <div id="other-platforms" ref={moreChannels} hidden={!expanded}>
            {expanded && (
              <div className={css.channels}>{other.map(renderChannel)}</div>
            )}
          </div>
          <button
            type="button"
            className={css.more}
            aria-expanded={expanded}
            aria-controls="other-platforms"
            onClick={(e) => {
              if (selected && !primary.includes(selected))
                setSelected(undefined);
              if (!expanded && e.detail === 0) {
                // Keyboard users should reach the newly revealed choices next.
                requestAnimationFrame(() =>
                  moreChannels.current
                    ?.querySelector<HTMLElement>("a,button")
                    ?.focus()
                );
              }
              setExpanded(!expanded);
            }}
          >
            {t(expanded ? "shareLess" : "shareMore")}
            <Icon name="down" size={15} />
          </button>
        </div>
        {imageChannel && (
          <div className={css.hint} id="share-instructions" role="status">
            <p>
              {t(
                unavailable ? "shareNoImage" : "shareImageHint",
                labels[imageChannel]
              )}
            </p>
          </div>
        )}
        {code && (
          <div className={css.code} id="share-instructions" role="status">
            <svg
              viewBox={code.viewBox}
              shapeRendering="crispEdges"
              role="img"
              aria-label={t("shareHint")}
            >
              <path fill="#101e33" d={code.path} />
            </svg>
            <p>{t("scanWechat")}</p>
          </div>
        )}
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
        {(canShare || showMedia) && (
          <div className={css.tools}>
            {showMedia &&
              (media ? (
                <a
                  href={media}
                  download={localMedia ? "FurniRadar.jpg" : undefined}
                  target={localMedia ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  onClick={() => localMedia && report("download")}
                >
                  <Icon name={localMedia ? "download" : "out"} size={17} />
                  {t(
                    items
                      ? "saveCard"
                      : localMedia
                      ? "shareSaveImage"
                      : "shareOpenImage"
                  )}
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
