import { siteUrl } from "@/const";

const id = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS;
let lastPage;

// Keep preview traffic and free-form queries out of our GA4 events.
function location() {
  return window.location.origin + window.location.pathname;
}

export function event(action, params = {}) {
  if (!id || window.location.origin !== siteUrl) return;
  window.gtag?.("event", action, {
    ...params,
    page_location: location(),
    site_language: document.documentElement.lang,
  });
}

export function pageview() {
  const page = location();
  if (lastPage === page) return;
  event("page_view", {
    page_title: document.title,
    page_referrer: lastPage || document.referrer.split(/[?#]/)[0],
  });
  lastPage = page;
}
