export interface Prices {
  high: number;
  low: number;
  close: number;
}

export function validPrices({ high, low, close }: Prices) {
  return [high, low, close].every(Number.isFinite) && low > 0 && low <= close && close <= high;
}

/** Calculate the final powers for consecutive closed candles, oldest first. */
export function elderRay(candles: readonly Prices[], period = 13) {
  if (!Number.isInteger(period) || period < 1 || candles.length < period) {
    throw new RangeError("Expected at least one full positive integer EMA period");
  }
  if (!candles.every(validPrices)) throw new RangeError("Invalid candle prices");

  const weight = 2 / (period + 1);
  let ema = candles.slice(0, period).reduce((sum, bar) => sum + bar.close, 0) / period;
  for (const bar of candles.slice(period)) {
    ema += weight * (bar.close - ema);
  }
  const { high, low } = candles[candles.length - 1];
  return { ema, bullPower: high - ema, bearPower: low - ema };
}
