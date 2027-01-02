import { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { useLocale } from "@/i18n";
import { socialCard, socialPhoto } from "@/social";
import type { Market } from "@/world";
import css from "@/styles/share.module.css";
import { Icon } from "./Icon";
import type { ShareItems, ShareKind } from "./ShareDialog";

const Dialog = dynamic(() => import("./ShareDialog"), { ssr: false });

type Props = {
  market: Market;
  path: string;
  title: string;
  image?: string;
  kind: ShareKind;
  navigation?: boolean;
  items?: ShareItems;
};

// A caller builds an explicit public path. Never forward window.location,
// which could contain a local filter reference, referrer or budget.
export default function ShareButton({
  market,
  path,
  title,
  image,
  kind,
  navigation,
  items,
}: Props) {
  const { locale, url, t } = useLocale();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const label = t(kind === "room" || kind === "plan" ? "shareSet" : "share");
  return (
    <>
      <button
        type="button"
        className={navigation ? "page-share" : css.trigger}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        <Icon name="share" size={navigation ? 20 : 17} />
        <span>{label}</span>
      </button>
      {open && (
        <Dialog
          key={market + path}
          market={market}
          title={title}
          kind={kind}
          link={path.startsWith("/?") ? url("/") + path.slice(1) : url(path)}
          image={
            image
              ? socialPhoto(image)
              : socialCard(path.split(/[?#]/)[0], locale)
          }
          items={items}
          close={close}
        />
      )}
    </>
  );
}
