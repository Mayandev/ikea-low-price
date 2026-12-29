import type { Market } from "../world";
import { siteUrl } from "../const";

type Action = "view" | "save" | "click";
const storageKey = "furniradar.activity";

// Count at most one of each action per browser, market, SKU and UTC day.
// The daily deduplication set stays in the browser. Never send identifiers.
export function countActivity(market: Market, id: string, action: Action) {
  if (
    typeof window === "undefined" ||
    window.location.origin !== siteUrl ||
    typeof window.fetch !== "function" ||
    navigator.webdriver ||
    navigator.doNotTrack === "1" ||
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl ||
    document.documentElement.dataset.analytics === "paused" ||
    window[`ga-disable-${process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS}`]
  )
    return;
  const day = new Date().toISOString().slice(0, 10);
  const key = [market, id, action].join("/");
  try {
    const last = JSON.parse(localStorage.getItem(storageKey) || "null");
    const actions: string[] =
      last?.day === day && Array.isArray(last.actions) ? last.actions : [];
    if (actions.includes(key)) return;
    localStorage.setItem(
      storageKey,
      JSON.stringify({ day, actions: [...actions, key] })
    );
  } catch {
    return;
  }
  // Saving, product navigation and external links must work independently.
  void window
    .fetch("/api/popular/" + market, {
      method: "POST",
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    })
    .catch(() => {});
}
