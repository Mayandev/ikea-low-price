import qrCode from "qrcode-generator";
import { useMemo, useState } from "react";
import { useLocale } from "@/i18n";
import { Icon } from "./Icon";

function qr(link: string) {
  const code = qrCode(0, "M");
  code.addData(link);
  code.make();
  const n = code.getModuleCount();
  let path = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (code.isDark(y, x)) path += "M" + x + " " + y + "h1v1h-1z";
  return { path, viewBox: "-4 -4 " + (n + 8) + " " + (n + 8) };
}

export default function ArShare({
  link,
  desktop,
}: {
  link: string;
  desktop: boolean;
}) {
  const { t } = useLocale();
  const code = useMemo(() => desktop && qr(link), [desktop, link]);
  const [status, setStatus] = useState<"copied" | "manual">();
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  return (
    <div className="ar-share">
      {code && (
        <svg
          viewBox={code.viewBox}
          shapeRendering="crispEdges"
          role="img"
          aria-label={t("arScan")}
        >
          <path fill="#101e33" d={code.path} />
        </svg>
      )}
      <div>
        {code && (
          <>
            <h3>{t("arScan")}</h3>
            <p>{t("arHow")}</p>
          </>
        )}
        {status === "manual" ? (
          <input
            readOnly
            type="text"
            aria-label={t("arCopy")}
            value={link}
            onFocus={(e) => e.target.select()}
          />
        ) : (
          <button type="button" onClick={copy} aria-live="polite">
            <Icon name={status ? "check" : "link"} size={16} />
            {t(status ? "arCopied" : "arCopy")}
          </button>
        )}
      </div>
    </div>
  );
}
