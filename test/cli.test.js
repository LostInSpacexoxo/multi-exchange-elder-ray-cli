import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function run(args, env = {}) {
  const result = spawnSync(process.execPath, ["--import", "./test/replay.js", ...args], {
    encoding: "utf8",
    env: { ...process.env, RUN_LIVE_TESTS: "", MOCK_FAILURE: "", ...env },
    timeout: 15000,
  });
  assert.ifError(result.error);
  return result;
}

test("CLI prints the aligned time and powers", () => {
  const { status, stdout, stderr } = run(["dist/cli.js", "--period", "3"]);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-01-01T22:00:00.000Z/);
  assert.match(stdout, /coinbase\s+BTC-USD\s+16.0000\s+6.0000\s+2.0000/);
});

test("incomplete JSON scan preserves successful rows and exits 1", () => {
  const { status, stdout } = run(["dist/cli.js", "--period", "3", "--json"], { MOCK_FAILURE: "1" });
  assert.equal(status, 1);
  const report = JSON.parse(stdout);
  assert.match(report.rows[2].error, /503/);
  assert.equal(report.rows[0].ema, 23);
});

test("bad arguments exit 2 with usage guidance", () => {
  const { status, stderr } = run(["dist/cli.js", "--period", "3.5"]);
  assert.equal(status, 2);
  assert.match(stderr, /Period must be an integer/);
});

test("live runner skips without explicit opt-in", () => {
  const { status, stdout } = run(["scripts/live.js"]);
  assert.equal(status, 0);
  assert.match(stdout, /SKIP/);
});

test("opt-in runner reports each result and fails on a missing venue under HTTP mocks", () => {
  const { status, stdout } = run(["scripts/live.js"], { RUN_LIVE_TESTS: "1", MOCK_FAILURE: "1" });
  assert.equal(status, 1);
  assert.match(stdout, /FAIL coinbase/);
  assert.equal(stdout.match(/^PASS /gm)?.length, 9);
});

test("opt-in runner reports all ten successful public reads under HTTP mocks", () => {
  const { status, stdout, stderr } = run(["scripts/live.js"], { RUN_LIVE_TESTS: "1" });
  assert.equal(status, 0, stderr);
  assert.equal(stdout.match(/^PASS /gm)?.length, 10);
  assert.match(stdout, /PASS coinbase BTC-USD 2026-01-01T22:00:00.000Z/);
});
