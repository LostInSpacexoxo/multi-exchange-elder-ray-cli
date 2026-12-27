import assert from "node:assert/strict";
import test from "node:test";
import { closedHistory, sharedStarts } from "../dist/history.js";

const bar = (start) => ({ start, high: 15, low: 9, close: 12 });
const history = (...times) => closedHistory(times.map(bar), 100, 10);

test("indexes only valid, closed and aligned candles, ignoring duplicates", () => {
  const values = [
    bar(90),
    bar(100),
    bar(110),
    bar(90),
    bar(83),
    bar(70),
    { ...bar(60), high: NaN },
    bar(50),
    bar(40),
    bar(-2000),
  ];
  assert.deepEqual(sharedStarts([closedHistory(values, 100, 10)], 10, 2), [40, 50]);
  assert.deepEqual(sharedStarts([history(70, 80, 90, 90, 100)], 10, 3), [70, 80, 90]);
});

test("use the newest sufficiently long common run, even if a venue lags", () => {
  const full = history(10, 20, 30, 40, 50, 60, 70, 80, 90);
  const sparse = history(80, 60, 50, 30, 20, 10);
  assert.deepEqual(sharedStarts([full, sparse], 10, 3), [10, 20, 30]);
  assert.deepEqual(sharedStarts([full, sparse], 10, 2), [50, 60]);
  assert.deepEqual(sharedStarts([full, sparse], 10, 4), []);
  assert.deepEqual(sharedStarts([], 10, 1), []);
});
