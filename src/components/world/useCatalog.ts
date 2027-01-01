import { useEffect, useState } from "react";
import type { Market, Product } from "@/world";

// The initial cards are already in the HTML. Keep one in-flight request per
// public slice. A quick filter change or opening the fit tools can reuse it.
const catalogues = new Map<string, Promise<Product[]>>();
export function getCatalog(market: Market | "all", version: string) {
  const path =
    (market === "all" ? "/market-index.json" : "/browse/" + market + ".json") +
    "?v=" +
    version;
  let task = catalogues.get(path);
  if (!task) {
    task = fetch(path, { referrerPolicy: "no-referrer" })
      .then(async (response) => {
        if (!response.ok) throw Error("Catalog unavailable");
        const items = await response.json();
        if (
          !Array.isArray(items) ||
          items.length === 0 ||
          (market !== "all" &&
            !items.every(
              (item) =>
                item.offers?.length === 1 && item.offers[0].key === market
            ))
        )
          throw Error("Unexpected market");
        return items as Product[];
      })
      .catch((error) => {
        catalogues.delete(path);
        throw error;
      });
    catalogues.set(path, task);
  }
  return task;
}
export function useCatalog(
  market: Market | "all",
  version: string,
  enabled: boolean
) {
  const [attempt, retry] = useState(0);
  const key = version + "-" + market;
  const [data, update] = useState<{ key: string; items?: Product[] }>();
  const items = data?.key === key ? data.items : undefined;
  useEffect(() => {
    if (!enabled || items) return;
    let active = true;
    getCatalog(market, version).then(
      (result) => {
        if (active) update({ key, items: result });
      },
      () => {
        if (active) update({ key });
      }
    );
    return () => {
      active = false;
    };
  }, [market, version, enabled, attempt, items, key]);
  return {
    items,
    failed: enabled && data?.key === key && !items,
    retry: () => {
      update(undefined);
      retry((n) => n + 1);
    },
  };
}
