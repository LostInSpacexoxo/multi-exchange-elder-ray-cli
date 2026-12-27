import { closedHistory, historySize, sharedStarts } from "./history.js";
import { elderRay, type Prices } from "./indicator.js";
import { type Asset, type Interval, markets, minutes } from "./venues.js";

export { type Asset, elderRay, type Interval, type Prices };

export interface ScanOptions {
  asset?: Asset;
  interval?: Interval;
  period?: number;
}

export type Venue = ReturnType<typeof markets>[number]["venue"];
export type Row = { venue: Venue; market: string } & (
  | ReturnType<typeof elderRay>
  | { error: string }
);

export interface Report {
  asset: Asset;
  interval: Interval;
  period: number;
  candleStart: string | null;
  candleEnd: string | null;
  bars: number;
  rows: Row[];
}

// Only surface status codes. SDK errors can also contain full request details.
function requestFailure(reason: unknown) {
  const code = reason && typeof reason === "object" && "code" in reason ? reason.code : undefined;
  const status =
    typeof code === "number" && Number.isInteger(code) && code >= 400 && code < 600
      ? ` (HTTP ${code})`
      : "";
  return `Public candle request failed${status}`;
}

export async function scan({
  asset = "BTC",
  interval = "1h",
  period = 13,
}: ScanOptions = {}): Promise<Report> {
  if (asset !== "BTC" && asset !== "ETH") throw new RangeError("Asset must be BTC or ETH");
  if (!Object.hasOwn(minutes, interval)) throw new RangeError("Interval must be 1m, 5m, 15m or 1h");
  if (!Number.isInteger(period) || period < 1 || period > historySize)
    throw new RangeError(`Period must be an integer from 1 to ${historySize}`);
  const step = minutes[interval] * 60000;
  const cutoff = Math.floor(Date.now() / step) * step;
  const venues = markets(asset, interval, cutoff);
  const responses = await Promise.allSettled(
    venues.map(async (venue) => closedHistory(await venue.load(), cutoff, step)),
  );
  const usable = responses
    .filter((response) => response.status === "fulfilled")
    .map((response) => response.value)
    .filter((history) => sharedStarts([history], step, period).length > 0);
  const starts = sharedStarts(usable, step, period);
  const last = starts.at(-1);
  const rows = venues.map(({ venue, market }, i): Row => {
    const response = responses[i];
    if (response.status === "rejected")
      return { venue, market, error: requestFailure(response.reason) };
    const history = response.value;
    if (!usable.includes(history))
      return { venue, market, error: "Insufficient consecutive closed candles" };
    if (!starts.length) return { venue, market, error: "No shared window of closed candles" };
    const candles = starts.map((time) => history.get(time) as Prices);
    return { venue, market, ...elderRay(candles, period) };
  });
  return {
    asset,
    interval,
    period,
    candleStart: last === undefined ? null : new Date(last).toISOString(),
    candleEnd: last === undefined ? null : new Date(last + step).toISOString(),
    bars: starts.length,
    rows,
  };
}
