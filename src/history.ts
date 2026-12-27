import { type Prices, validPrices } from "./indicator.js";

export const historySize = 200;

export interface Candle extends Prices {
  start: number;
}

export function closedHistory(candles: Candle[], cutoff: number, step: number) {
  const history = new Map<number, Prices>();
  for (const candle of candles) {
    const { start } = candle;
    if (
      start >= cutoff - historySize * step &&
      start < cutoff &&
      start % step === 0 &&
      validPrices(candle)
    ) {
      history.set(start, candle);
    }
  }
  return history;
}

// Walk backwards to avoid using any prices after the comparison bucket.
export function sharedStarts(histories: Map<number, Prices>[], step: number, period: number) {
  if (!histories.length) return [];
  const common = [...histories[0].keys()].filter((time) =>
    histories.every((history) => history.has(time)),
  );
  const run: number[] = [];
  for (const time of common.sort((a, b) => b - a)) {
    if (run.length && run[run.length - 1] !== time + step) {
      if (run.length >= period) break;
      run.length = 0;
    }
    run.push(time);
  }
  return run.length >= period ? run.reverse() : [];
}
