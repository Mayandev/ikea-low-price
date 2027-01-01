import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { defaultMarket, isMarket, Market } from "@/world";

const key = "furniradar.market";
export function preferred(locale?: string) {
  try {
    const saved = localStorage.getItem(key);
    if (isMarket(saved)) return saved;
  } catch {}
  const language = navigator.language.toLowerCase();
  const region = language.match(/-(cn|au|gb|us|jp|de)(?:-|$)/)?.[1];
  if (isMarket(region)) return region;
  if (language.startsWith("zh")) return "cn";
  if (language.startsWith("ja")) return "jp";
  if (language.startsWith("de")) return "de";
  return language.startsWith("en") ? "us" : defaultMarket(locale);
}

// Static HTML is deterministic per language. Never redirect a regional URL.
export function useMarket(fixed?: Market) {
  const router = useRouter();
  const [market, setMarket] = useState(() => defaultMarket(router.locale));
  const requested = router.query.market;
  useEffect(() => {
    if (!router.isReady) return;
    const selected = fixed || (isMarket(requested) ? requested : undefined);
    setMarket(selected || preferred(router.locale));
    if (
      selected &&
      (router.pathname === "/" ||
        router.pathname === "/[market]" ||
        router.pathname.startsWith("/furniture/") ||
        router.pathname.startsWith("/budget/") ||
        router.pathname.startsWith("/category/") ||
        router.pathname.startsWith("/ideas/") ||
        router.pathname.startsWith("/alternatives/") ||
        router.pathname.startsWith("/rankings/") ||
        router.pathname.startsWith("/ikea-ar") ||
        router.pathname === "/room-studio" ||
        router.pathname === "/saved")
    ) {
      try {
        localStorage.setItem(key, selected);
      } catch {}
    }
  }, [fixed, requested, router.isReady, router.locale, router.pathname]);
  return fixed || (isMarket(requested) ? requested : market);
}
