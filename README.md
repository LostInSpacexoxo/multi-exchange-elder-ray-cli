# multi-exchange-elder-ray-cli

Compare Elder Ray bull and bear power across ten markets on the **same closed candle**. Version 0.1.0 provides a command-line scanner and a typed ESM library. Both use public market data only. No account, credentials or trading permissions are needed.

## Install and run

Use Node.js 22.20.0 or later and npm. From the repository root, install the locked dependencies and build the CLI.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These scan commands read public production market data.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --interval 15m --period 13 --json
```

| Option | Accepted values | Default |
| --- | --- | --- |
| `--asset` | `BTC`, `ETH` | `BTC` |
| `--interval` | `1m`, `5m`, `15m`, `1h` | `1h` |
| `--period` | Integer from 1 through 200 | 13 |
| `--json` | Full precision values and per-venue errors | Table with four decimal places |

Exit status is 0 for a complete comparison, 1 for any venue error and 2 for invalid arguments. Failed requests and venues without enough consecutive data get an error row. The scanner compares the remaining venues. If their histories have no common run long enough for the period, the report has null timestamps and no indicator values.

## Reproduce a comparison offline

This command replays fixed responses through all ten SDKs. The output below comes from that command. The fixtures use identical prices so that differences in field order or timestamp handling are easy to spot. Coinbase returns newest-first data with the last closed bucket missing, so every row uses the preceding hour.

```sh
node --import ./test/replay.js dist/cli.js --period 3
```

```text
BTC  1h  EMA(3)  4 shared candles
2026-01-01T22:00:00.000Z to 2026-01-01T23:00:00.000Z (end exclusive)
Venue        Market                EMA     Bull power     Bear power
gateio       BTC_USDT          16.0000         6.0000         2.0000
kucoin       BTC-USDT          16.0000         6.0000         2.0000
coinbase     BTC-USD           16.0000         6.0000         2.0000
hyperliquid  BTC-PERP          16.0000         6.0000         2.0000
kraken       XBTUSD            16.0000         6.0000         2.0000
htx          btcusdt           16.0000         6.0000         2.0000
binance      BTCUSDT           16.0000         6.0000         2.0000
bybit        BTCUSDT           16.0000         6.0000         2.0000
okx          BTC-USDT          16.0000         6.0000         2.0000
bitget       BTCUSDT           16.0000         6.0000         2.0000
```

The first three closes of 10, 14 and 12 seed the EMA at 12. The fourth close of 20 moves it to 16. The candle high of 22 gives bull power 6 and the low of 18 gives bear power 2.

## How the scanner compares candles

1. Capture the start of the current UTC bucket before fetching. Keep up to 200 closed buckets per venue, checking completion flags where available. The cutoff depends on the system clock.
2. Convert candle starts to milliseconds, deduplicate by start time and discard invalid prices and off-grid times. [Coinbase public candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles) use named fields and Unix seconds. The scanner never relies on response order.
3. Find the latest common candle with at least one full period of uninterrupted shared history. Walk back to the first gap or the history limit. Never fill gaps. Check `candleStart` and `candleEnd` (exclusive) for the actual comparison time, which can lag the most recent close. The report's `bars` is the number of candles used on every successful venue.
4. Starting with the mean of the first period of closes, apply `EMA += 2 / (period + 1) * (close - EMA)` in time order. **Bull power** is the final high minus EMA. **Bear power** is the final low minus EMA. Either can have either sign.

Values are in each market's price units. Coinbase and Kraken use USD spot pairs. Hyperliquid uses the native perpetual. The other seven markets use USDT spot pairs. The scanner makes no currency or contract adjustments.

## Use the ESM library

To install the built package in a new local project, run these commands from the repository root after `npm ci`. Packing runs the build automatically.

```sh
npm pack
mkdir -p .tmp/example
cd .tmp/example
npm init -y
npm install ../../multi-exchange-elder-ray-cli-0.1.0.tgz
npx --no-install multi-exchange-elder-ray-cli --help
```

In an `.mjs` file in that project, use `elderRay` with consecutive, closed candles ordered oldest first. Calling `scan` makes the same public requests as the CLI.

```js
import { elderRay, scan } from "multi-exchange-elder-ray-cli";

const candles = [
  { high: 12, low: 8, close: 10 },
  { high: 16, low: 12, close: 14 },
  { high: 14, low: 10, close: 12 },
  { high: 22, low: 18, close: 20 },
];
console.log(elderRay(candles, 3));
// { ema: 16, bullPower: 6, bearPower: 2 }

const report = await scan({ asset: "BTC", interval: "5m", period: 13 });
console.log(report.candleStart, report.candleEnd);
console.table(report.rows);
```

## SDKs

This project uses the Siebly SDKs because their typed REST clients make it easy to check request parameters and response fields. The SDKs handle request signing for authenticated methods. This scanner uses only public methods and leaves broker and referral defaults intact.

| Venue | npm | GitHub |
| --- | --- | --- |
| Gate.io | [gateio-api](https://www.npmjs.com/package/gateio-api) | [Source](https://github.com/sieblyio/gateio-api) |
| KuCoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [Source](https://github.com/sieblyio/kucoin-api) |
| Coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [Source](https://github.com/sieblyio/coinbase-api) |
| Hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Source](https://github.com/sieblyio/hyperliquid-api) |
| Kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [Source](https://github.com/sieblyio/kraken-api) |
| HTX | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [Source](https://github.com/sieblyio/htx-api) |
| Binance | [binance](https://www.npmjs.com/package/binance) | [Source](https://github.com/sieblyio/binance) |
| Bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [Source](https://github.com/sieblyio/bybit-api) |
| OKX | [okx-api](https://www.npmjs.com/package/okx-api) | [Source](https://github.com/sieblyio/okx-api) |
| Bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [Source](https://github.com/sieblyio/bitget-api) |

## Checks

From the repository root, run the following checks. The offline tests intercept HTTP beneath the SDK clients and block unmocked requests. Package verification requires npm and tar. It packs the project, checks archive contents for unexpected files, common secrets and private paths, then installs the archive in a temporary project and checks the dependency tree, CLI and ESM library.

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

The live check skips by default. When production market data access is permitted, the following command requests public BTC candles through all ten clients. It prints PASS or FAIL per venue and exits nonzero on any failure.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

## License

[MIT](LICENSE)
