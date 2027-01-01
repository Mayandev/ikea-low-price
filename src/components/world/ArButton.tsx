import { preloadMeshes, viewerSource } from "./sceneAssets";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { arVariant, asset, canPreview, Measured, parseScene } from "@/ar";
import { useLocale } from "@/i18n";
import { event as track } from "@/utils/ga";
import type { Market, Product } from "@/world";
import { Icon } from "./Icon";

function Loading({
  error,
  retry,
}: {
  error?: Error | null;
  retry?: () => void;
}) {
  const { t } = useLocale();
  return (
    <div className="ar-wait" role="status">
      {error ? <button onClick={retry}>{t("retry")}</button> : t("loading")}
    </div>
  );
}

const ArViewer = dynamic(() => import("./ArViewer"), {
  ssr: false,
  loading: Loading,
});
type Props = { products: Product[]; market: Market; saved?: boolean };

export default function ArButton({ products, market, saved }: Props) {
  const options = products.filter(canPreview);
  if (options.length < (saved ? 2 : 1)) return null;
  return <PreviewButton options={options} market={market} saved={saved} />;
}

function PreviewButton({
  options,
  market,
  saved,
}: Omit<Props, "products"> & { options: Measured[] }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const dialog = useRef<
    HTMLDialogElement & { showModal?: () => void; close?: () => void }
  >(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const finder = router.pathname.startsWith("/ikea-ar");
  const title = t(saved ? "arGroup" : finder ? "arHome" : "arTryModel");

  useEffect(() => {
    if (saved || router.pathname !== "/product/[id]" || !router.isReady) return;
    const follow = () => {
      if (parseScene(window.location.hash)) setOpen(true);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [router.isReady, router.pathname, saved]);

  const close = useCallback(() => {
    setOpen(false);
    if (!saved && parseScene(window.location.hash)) {
      router.replace(router.asPath.split("#")[0], undefined, {
        shallow: true,
        scroll: false,
      });
    }
  }, [router, saved]);

  const primary = asset(options[0]);
  const poster =
    !saved &&
    options[0].render &&
    "/thumb/pieces/" + options[0].render + ".webp";
  const secondary = saved && options[1] ? asset(options[1]) : undefined;
  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    // No viewer traffic until a visitor opens the dialog. Begin fetching
    // the viewer and visible meshes alongside React, before the WebGL check.
    let hint: HTMLLinkElement | undefined;
    let release: (() => void) | undefined;
    if (
      window.WebGL2RenderingContext &&
      window.customElements &&
      !customElements.get("model-viewer")
    ) {
      hint = document.createElement("link");
      hint.rel = "modulepreload";
      hint.href = viewerSource;
      document.head.appendChild(hint);
      release = preloadMeshes(
        secondary ? [primary + ".glb", secondary + ".glb"] : [primary + ".glb"]
      );
    }
    const previous = document.body.style.overflow;
    const back = trigger.current;
    document.body.style.overflow = "hidden";
    const cancel = (e: Event) => {
      e.preventDefault();
      close();
    };
    element.addEventListener("cancel", cancel);
    if (element.showModal) element.showModal();
    else element.setAttribute("open", "");
    track("open_ar_preview", {
      market,
      placement: saved ? "saved" : finder ? "ikea-ar" : "product",
    });
    return () => {
      hint?.remove();
      release?.();
      element.removeEventListener("cancel", cancel);
      element.close?.();
      document.body.style.overflow = previous;
      back?.focus({ preventScroll: true });
    };
  }, [open, market, saved, finder, close, primary, secondary]);

  const variant = arVariant(options[0], market, locale);
  const button = (
    <button
      ref={trigger}
      type="button"
      className="ar-trigger"
      aria-label={
        finder
          ? [title, options[0].name, variant].filter(Boolean).join(" · ")
          : undefined
      }
      aria-haspopup="dialog"
      onClick={() => setOpen(true)}
    >
      <Icon name="cube" size={20} />
      {title}
      <span>AR</span>
    </button>
  );
  return (
    <>
      {saved ? (
        <div className="ar-saved">
          {button}
          <p>{t("arGroupIntro")}</p>
        </div>
      ) : (
        button
      )}
      {open && (
        <dialog
          className="ar-dialog"
          data-poster={!!poster || undefined}
          style={
            poster
              ? ({ "--ar-poster": 'url("' + poster + '")' } as CSSProperties)
              : undefined
          }
          aria-label={title}
          ref={dialog}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <button
            type="button"
            className="ar-close"
            aria-label={t("close")}
            onClick={close}
          >
            <Icon name="close" size={19} />
          </button>
          <ArViewer options={options} market={market} saved={saved} />
        </dialog>
      )}
    </>
  );
}
