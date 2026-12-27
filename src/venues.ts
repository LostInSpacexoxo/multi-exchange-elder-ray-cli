import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV3 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import { type Candle, historySize } from "./history.js";

export const minutes = { "1m": 1, "5m": 5, "15m": 15, "1h": 60 } as const;
export type Interval = keyof typeof minutes;
export type Asset = "BTC" | "ETH";
const granularity = {
  "1m": "ONE_MINUTE",
  "5m": "FIVE_MINUTE",
  "15m": "FIFTEEN_MINUTE",
  "1h": "ONE_HOUR",
} as const;
const network = { timeout: 15000 };

function candle(
  start: number,
  high: string | number,
  low: string | number,
  close: string | number,
): Candle {
  return { start, high: Number(high), low: Number(low), close: Number(close) };
}

function standard([time, , high, low, close]: (string | number)[]) {
  return candle(Number(time), high, low, close);
}

export function markets(asset: Asset, interval: Interval, cutoff: number) {
  const duration = minutes[interval];
  const start = cutoff - historySize * duration * 60000;
  const limit = historySize + 1; // Allow for a still-forming candle.
  const symbol = `${asset}USDT`;
  const dashed = `${asset}-USDT`;
  const pair = asset === "BTC" ? "XBTUSD" : "ETHUSD";
  const bar = interval === "1h" ? "1H" : interval;
  return [
    {
      venue: "gateio",
      market: `${asset}_USDT`,
      async load() {
        const data = await new Gate({}, network).getSpotCandles({
          currency_pair: this.market,
          interval,
          limit,
        });
        return data
          .filter((row) => String(row[7]) !== "false")
          .map(([time, , close, high, low]) => candle(Number(time) * 1000, high, low, close));
      },
    },
    {
      venue: "kucoin",
      market: dashed,
      async load() {
        const { data } = await new Kucoin({}, network).getKlines({
          symbol: dashed,
          type: duration === 60 ? "1hour" : `${duration}min`,
          startAt: start / 1000,
          endAt: cutoff / 1000,
        });
        return data.map(([time, , close, high, low]) =>
          candle(Number(time) * 1000, high, low, close),
        );
      },
    },
    {
      venue: "coinbase",
      market: `${asset}-USD`,
      async load() {
        const { candles } = await new Coinbase({}, network).getPublicProductCandles({
          product_id: this.market,
          start: String(start / 1000),
          end: String(cutoff / 1000),
          granularity: granularity[interval],
          limit,
        });
        return candles.map((row) => candle(Number(row.start) * 1000, row.high, row.low, row.close));
      },
    },
    {
      venue: "hyperliquid",
      market: `${asset}-PERP`,
      async load() {
        const data = await new Hyperliquid({}, network).getCandles({
          coin: asset,
          interval,
          startTime: start,
          endTime: cutoff,
        });
        return data.map((row) => candle(row.t, row.h, row.l, row.c));
      },
    },
    {
      venue: "kraken",
      market: pair,
      async load() {
        const { result } = await new Kraken({}, network).getCandles({
          pair,
          interval: duration,
          since: start / 1000,
        });
        // Kraken uses a canonical pair key (e.g. XXBTZUSD) alongside a numeric cursor.
        const data = Object.values(result).find((value) => Array.isArray(value));
        return (data ?? []).map(([time, , high, low, close]) =>
          candle(time * 1000, high, low, close),
        );
      },
    },
    {
      venue: "htx",
      market: symbol.toLowerCase(),
      async load() {
        const { data } = await new Htx({}, network).getKlines({
          symbol: this.market,
          period: `${duration}min`,
          size: limit,
        });
        return data.map((row) => candle(row.id * 1000, row.high, row.low, row.close));
      },
    },
    {
      venue: "binance",
      market: symbol,
      async load() {
        return (await new Binance({}, network).getKlines({ symbol, interval, limit })).map(
          standard,
        );
      },
    },
    {
      venue: "bybit",
      market: symbol,
      async load() {
        const { result } = await new Bybit({}, network).getKline({
          category: "spot",
          symbol,
          interval: `${duration}`,
          limit,
        });
        return result.list.map(standard);
      },
    },
    {
      venue: "okx",
      market: dashed,
      async load() {
        const data = await new Okx({}, network).getCandles({
          instId: dashed,
          bar,
          limit: String(limit),
        });
        return data.filter((row) => row[8] === "1").map(standard);
      },
    },
    {
      venue: "bitget",
      market: symbol,
      async load() {
        const { data } = await new Bitget({}, network).getCandles({
          category: "SPOT",
          symbol,
          interval: bar,
          limit: String(limit),
        });
        return data.map(standard);
      },
    },
  ] as const;
}
