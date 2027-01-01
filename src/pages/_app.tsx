import { AppProps } from "next/app";
import { useRouter } from "next/router";
import { useEffect } from "react";

import AnalyticsStatus from "@/components/world/AnalyticsStatus";
import * as ga from "@/utils/ga";

import "@/styles/global.css";
import "@/styles/world.css";
import "@/styles/shopping.css";
import "@/styles/planner.css";
import "@/styles/alternatives.css";
import "@/styles/history.css";
import "@/styles/watch.css";
import "@/styles/rankings.css";
import "@/styles/series.css";
import "@/styles/nearBudget.css";
import "@/styles/header.css";
import "@/styles/discovery.css";
import "@/styles/quickBudget.css";
import "@/styles/discoveryGrid.css";
import "@/styles/fit.css";
import "@/styles/ar.css";
import "@/styles/arMeasure.css";
import { LocaleProvider } from "@/i18n";
import { FavoriteProvider } from "@/components/world/Shell";

export default function MyApp({ Component, pageProps }: AppProps) {
  const router = useRouter();

  useEffect(() => {
    ga.pageview();
    router.events.on("routeChangeComplete", ga.pageview);
    return () => router.events.off("routeChangeComplete", ga.pageview);
  }, [router.events]);
  return (
    <LocaleProvider value={router.locale || "zh-CN"}>
      <FavoriteProvider>
        <AnalyticsStatus />
        <Component {...pageProps} />
      </FavoriteProvider>
    </LocaleProvider>
  );
}
