import { useEffect, useRef } from "react";
import { event } from "@/utils/ga";

// Wait for the full index and the last keystroke. A sort, page or price
// filter can change the result count without being another search.
export function useSearchAnalytics(
  query: string,
  count: number | undefined,
  section: string,
  market: string
) {
  const last = useRef("");
  const term = query.trim();
  useEffect(() => {
    if (!term) {
      last.current = "";
      return;
    }
    const key = JSON.stringify([market, section, term]);
    if (count === undefined || last.current === key) return;
    const timer = window.setTimeout(() => {
      event("catalog_search", { result_count: count, section, market });
      last.current = key;
    }, 750);
    return () => window.clearTimeout(timer);
  }, [term, count, section, market]);
}
