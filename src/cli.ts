#!/usr/bin/env node
import { parseArgs } from "node:util";
import { type Asset, type Interval, type Report, scan } from "./index.js";

const help = `Usage: multi-exchange-elder-ray-cli [options]

Compare Elder Ray on the latest shared closed candle across ten venues.
  --asset BTC|ETH           Base asset (default BTC)
  --interval 1m|5m|15m|1h   Candle duration (default 1h)
  --period 1..200           EMA period (default 13)
  --json                    Print the full report as JSON
  -h, --help                Show this help`;

function table(report: Report) {
  const { asset, interval, period, candleStart, candleEnd, bars, rows } = report;
  const lines = [`${asset}  ${interval}  EMA(${period})  ${bars} shared candles`];
  if (candleStart) lines.push(`${candleStart} to ${candleEnd} (end exclusive)`);
  const columns = (venue: string, market: string, ...values: string[]) =>
    [venue.padEnd(12), market.padEnd(10), ...values.map((value) => value.padStart(14))].join(" ");
  lines.push(columns("Venue", "Market", "EMA", "Bull power", "Bear power"));
  for (const row of rows) {
    const values =
      "error" in row
        ? [row.error]
        : [row.ema, row.bullPower, row.bearPower].map((value) => value.toFixed(4));
    lines.push(columns(row.venue, row.market, ...values));
  }
  return lines.join("\n");
}

async function main() {
  const { values } = parseArgs({
    options: {
      asset: { type: "string" },
      interval: { type: "string" },
      period: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(help);
    return;
  }
  const report = await scan({
    asset: values.asset as Asset | undefined,
    interval: values.interval as Interval | undefined,
    period: values.period === undefined ? undefined : Number(values.period),
  });
  console.log(values.json ? JSON.stringify(report, null, 2) : table(report));
  if (report.rows.some((row) => "error" in row)) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Scan failed");
  console.error("Run with --help for usage.");
  process.exitCode = 2;
}
