import type { Observation } from "./world";

const dayMs = 86400000;

// Each row is one validated observation, oldest first. Compare only
// consecutive days in the latest run of the same offer and pack.
export function recentHistory(rows: Observation[], days: 30 | 90) {
  const latest = rows[rows.length - 1];
  const end = Date.parse(latest[0]);
  let length = 1;
  while (length < Math.min(90, rows.length)) {
    const [date, , kind, pack] = rows[rows.length - 1 - length];
    if (
      !kind ||
      kind !== latest[2] ||
      pack !== latest[3] ||
      end - Date.parse(date) !== length * dayMs
    )
      break;
    length++;
  }

  const series = rows.slice(-Math.min(days, length));
  const prices = series.map((row) => row[1]);
  let lastDrop;
  for (let i = series.length - 1; i > 0; i--) {
    if (prices[i] < prices[i - 1]) {
      lastDrop = { day: series[i][0], before: prices[i - 1], after: prices[i] };
      break;
    }
  }
  return {
    series,
    hasLongRange: length > 30,
    interrupted: length < Math.min(days, rows.length),
    low: Math.min(...prices),
    high: Math.max(...prices),
    average:
      prices.reduce((sum, n) => sum + Math.round(n * 100), 0) /
      prices.length /
      100,
    lastDrop,
  };
}

// Build-time disclosure boundary. Pick fields explicitly so that adding a field
// (or a chart series) to recentHistory cannot expose it in Next page props.
function period(rows: Observation[], days: 30 | 90) {
  const { series, low, high, average, interrupted, lastDrop } = recentHistory(
    rows,
    days
  );
  return {
    count: series.length,
    low,
    high,
    average: Math.round(average * 100) / 100,
    interrupted,
    lastDrop: lastDrop
      ? { before: lastDrop.before, after: lastDrop.after }
      : null,
  };
}

export function summarizeHistory(rows: Observation[]) {
  if (!rows.length) throw new Error("Missing verified price");
  const [date, , kind] = rows[rows.length - 1];
  const long = period(rows, 90);
  return {
    date,
    kind: kind || "",
    long,
    short: long.count > 30 ? period(rows, 30) : null,
  };
}

export type HistorySummary = ReturnType<typeof summarizeHistory>;
