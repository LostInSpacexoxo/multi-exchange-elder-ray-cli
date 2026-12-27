import assert from "node:assert/strict";
import test from "node:test";
import { elderRay } from "../dist/index.js";

const bars = [10, 14, 12, 20].map((close) => ({ high: close + 2, low: close - 1, close }));

test("SMA seed, then EMA update, with both powers allowed to be positive", () => {
  assert.deepEqual(elderRay(bars.slice(0, 3), 3), { ema: 12, bullPower: 2, bearPower: -1 });
  assert.deepEqual(elderRay(bars, 3), { ema: 16, bullPower: 6, bearPower: 3 });
});

test("defaults to 13 periods and permits negative bull power", () => {
  const history = Array(13).fill({ high: 25, low: 21, close: 24 });
  assert.deepEqual(elderRay([...history, bars[0]]), { ema: 22, bullPower: -10, bearPower: -13 });
});

test("rejects bad periods, short series and invalid prices", () => {
  for (const period of [0, -1, 1.5, NaN, 5]) {
    assert.throws(() => elderRay(bars, period), RangeError);
  }
  for (const close of [NaN, Infinity, 0, 20]) {
    assert.throws(() => elderRay([{ ...bars[0], close }, ...bars], 3), RangeError);
  }
});
