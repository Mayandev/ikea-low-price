import { useEffect, useState } from "react";
import { useLocale } from "@/i18n";
import { pauseKey } from "@/utils/ga";

export default function AnalyticsStatus() {
  const { t } = useLocale();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setPaused(document.documentElement.dataset.analytics === "paused");
  }, []);
  if (!paused) return null;
  function resume() {
    try {
      localStorage.removeItem(pauseKey);
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.delete("analytics");
    window.location.replace(url.href);
  }
  return (
    <aside className="analytics-status" role="status">
      {t("analyticsPaused")}
      <button type="button" onClick={resume}>
        {t("resumeAnalytics")}
      </button>
    </aside>
  );
}
