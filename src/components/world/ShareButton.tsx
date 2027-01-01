import { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { useLocale } from "@/i18n";
import { socialCard, socialPhoto } from "@/social";
import css from "@/styles/share.module.css";
import { Icon } from "./Icon";
import type { ShareItems } from "./ShareDialog";

const Dialog = dynamic(() => import("./ShareDialog"), { ssr: false });

type Props = {
  path: string;
  title: string;
  image?: string;
  kind: "product" | "collection" | "room";
  compact?: boolean;
  items?: ShareItems;
};

// A caller builds an explicit public path. Never forward window.location,
// which could contain a local filter reference, referrer or budget.
export default function ShareButton({
  path,
  title,
  image,
  kind,
  compact,
  items,
}: Props) {
  const { locale, url, t } = useLocale();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const label = t(kind === "room" ? "shareSet" : "share");
  return (
    <>
      <button
        type="button"
        className={css.trigger}
        data-compact={compact}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        <Icon name="share" size={17} />
        {!compact && label}
      </button>
      {open && (
        <Dialog
          key={path}
          title={title}
          kind={kind}
          link={url(path)}
          image={
            image ? socialPhoto(image) : socialCard(path.split("?")[0], locale)
          }
          items={items}
          close={close}
        />
      )}
    </>
  );
}
