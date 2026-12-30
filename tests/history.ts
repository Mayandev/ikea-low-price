import { strict as assert } from "assert";
import type { Observation } from "../src/world";
import { recentHistory, summarizeHistory } from "../src/history";

const sample = (
  day: number,
  price: number,
  kind = "REG",
  pack = ""
): Observation => [
  new Date(Date.UTC(2024, 0, day)).toISOString().slice(0, 10),
  price,
  kind,
  pack,
];

const baseline = sample(1, 9.99);
const first = recentHistory([baseline], 90);
assert.deepEqual(first.series, [baseline]);
assert.equal(first.lastDrop, undefined);
assert.equal(first.interrupted, false);
assert.equal(first.hasLongRange, false);

for (const previous of [
  sample(1, 29.99), // missing day
  sample(2, 29.99, "FAM"),
  sample(2, 29.99, "REG", "2 件装"),
  ["2024-01-02", 29.99] as Observation, // no known pack or offer type
]) {
  const end = sample(3, 9.99);
  const run = recentHistory([sample(0, 12), previous, end], 90);
  assert.deepEqual(run.series, [end]);
  assert.equal(run.interrupted, true);
  assert.equal(run.lastDrop, undefined);
}

const run = recentHistory(
  [12.99, 9.99, 11.99, 10.99, 11.99].map((price, i) => sample(i + 1, price)),
  30
);
assert.equal(run.low, 9.99);
assert.equal(run.high, 12.99);
assert.equal(run.average, 11.59);
assert.deepEqual(run.lastDrop, {
  day: "2024-01-04",
  before: 11.99,
  after: 10.99,
});

// Straddles leap day. A drop immediately before the window must not leak in.
const rows = Array.from({ length: 91 }, (_, i) =>
  sample(i + 1, i < 61 ? 10 : 8)
);
const long = recentHistory(rows, 90);
assert.equal(long.series.length, 90);
assert.equal(long.hasLongRange, true);
assert.equal(long.interrupted, false);
assert.equal(long.lastDrop?.day, rows[61][0]);
const short = recentHistory(rows, 30);
assert.deepEqual(short.series, rows.slice(-30));
assert.equal(short.lastDrop, undefined);
assert.equal(short.low, short.high);
assert.equal(short.average, 8);
assert.equal(short.interrupted, false);
assert.equal(recentHistory(short.series, 90).hasLongRange, false);

const summary = summarizeHistory(rows);
assert.equal(summary.long.count, 90);
assert.equal(summary.short?.count, 30);
assert.equal(summary.short?.lastDrop, null);
assert.deepEqual(summary.long.lastDrop, { before: 10, after: 8 });
assert.equal(summary.date, rows[90][0]);
assert.equal(summarizeHistory([baseline]).short, null);
assert.throws(() => summarizeHistory([]));
assert.deepEqual(Object.keys(summary).sort(), [
  "date",
  "kind",
  "long",
  "short",
]);
assert.deepEqual(Object.keys(summary.long).sort(), [
  "average",
  "count",
  "high",
  "interrupted",
  "lastDrop",
  "low",
]);
const serialized = JSON.stringify(summary);
assert(!serialized.includes("["));
for (const [date] of rows.slice(0, -1)) assert(!serialized.includes(date));
