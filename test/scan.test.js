import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import nock from "nock";
import { scan } from "../dist/index.js";
import { cutoff, hour, mockMarkets } from "./fixtures.js";

beforeEach((t) => t.mock.method(Date, "now", () => cutoff + 5000));
afterEach(() => {
  const pending = nock.pendingMocks();
  nock.cleanAll();
  assert.deepEqual(pending, []);
});

test("ten SDKs align on the previous bucket when newest-first Coinbase skips a close", async () => {
  mockMarkets();
  const report = await scan({ period: 3 });
  assert.equal(report.rows.length, 10);
  assert.equal(report.candleStart, new Date(cutoff - 2 * hour).toISOString());
  assert.equal(report.bars, 4);
  for (const row of report.rows) {
    assert.equal(row.error, undefined, row.venue);
    assert.deepEqual([row.ema, row.bullPower, row.bearPower], [16, 6, 2], row.venue);
  }
});

test("failed venue is identified without preventing comparison of the others", async () => {
  mockMarkets({ coinbaseStatus: 503 });
  const report = await scan({ period: 3 });
  assert.equal(report.candleStart, new Date(cutoff - hour).toISOString());
  assert.deepEqual(
    report.rows.filter((row) => row.error).map((row) => row.venue),
    ["coinbase"],
  );
  assert.equal(report.rows[2].error, "Public candle request failed (HTTP 503)");
  assert.equal(report.rows[0].ema, 23);
});

for (const flag of ["gateClosed", "okxClosed"]) {
  test(`honors negative ${flag} even after local cutoff`, async () => {
    mockMarkets({ coinbaseStatus: 503, [flag]: false });
    const report = await scan({ period: 3 });
    assert.equal(report.candleStart, new Date(cutoff - 2 * hour).toISOString());
  });
}

test("no fabricated output with insufficient history", async () => {
  mockMarkets();
  const report = await scan();
  assert.equal(report.candleStart, null);
  assert.ok(report.rows.every((row) => row.error && !("ema" in row)));
});

test("invalid options rejected before fetching", async () => {
  for (const options of [
    { period: 0 },
    { period: 201 },
    { interval: "2d" },
    { asset: "BAD" },
    { interval: "constructor" },
  ]) {
    await assert.rejects(scan(options), RangeError);
  }
});
