import nock from "nock";

process.env.NO_PROXY = "*";
if (!nock.isActive()) throw new Error("Offline tests require HTTP interception");
nock.disableNetConnect();

export const cutoff = Date.parse("2026-01-02T00:00:00Z");
export const hour = 3600000;

// At the shared candle, the first three closes average 12. The next close
// is 20, giving EMA 16. The final closed bar is missing on Coinbase.
export function mockMarkets({
  coinbaseStatus = 200,
  gateClosed = true,
  okxClosed = true,
  warmup = 0,
} = {}) {
  const bars = [...Array(warmup).fill(10), 10, 14, 12, 20, 30, 90].map((c, i) => {
    const ms = cutoff + (i - warmup - 5) * hour;
    return {
      ms,
      sec: String(ms / 1000),
      o: String(c - 1),
      h: String(c + 2),
      l: String(c - 2),
      c: String(c),
    };
  });
  const tuple = ({ ms, o, h, l, c }) => [String(ms), o, h, l, c, "2", "3"];
  const newest = bars.toReversed();
  function get(host, path, query, body, status = 200) {
    nock(`https://${host}`)
      .get(path)
      .query((params) => Object.entries(query).every(([key, value]) => params[key] === value))
      .reply(status, body);
  }
  get(
    "api.gateio.ws",
    "/api/v4/spot/candlesticks",
    { currency_pair: "BTC_USDT", interval: "1h" },
    bars.map(({ sec, c, h, l, o }, i) => [
      sec,
      "2",
      c,
      h,
      l,
      o,
      "3",
      String(i !== warmup + 5 && (gateClosed || i !== warmup + 4)),
    ]),
  );
  get(
    "api.kucoin.com",
    "/api/v1/market/candles",
    { symbol: "BTC-USDT", type: "1hour" },
    { code: "200000", data: newest.map(({ sec, c, h, l, o }) => [sec, o, c, h, l, "2", "3"]) },
  );
  get(
    "api.coinbase.com",
    "/api/v3/brokerage/market/products/BTC-USD/candles",
    {
      start: String((cutoff - 200 * hour) / 1000),
      end: String(cutoff / 1000),
      granularity: "ONE_HOUR",
    },
    {
      candles: newest
        .filter(({ ms }) => ms !== cutoff - hour)
        .map(({ sec, o, h, l, c }) => ({
          start: sec,
          high: h,
          low: l,
          open: o,
          close: c,
          volume: "2",
        })),
    },
    coinbaseStatus,
  );

  const info = nock("https://api.hyperliquid.xyz");
  info
    .post("/info", { type: "allPerpMetas" })
    .reply(200, [{ universe: [{ name: "BTC", szDecimals: 5 }] }]);
  info.post("/info", { type: "perpDexs" }).reply(200, [null]);
  info.post("/info", { type: "spotMeta" }).reply(200, { tokens: [], universe: [] });
  info
    .post("/info", {
      type: "candleSnapshot",
      req: { coin: "BTC", interval: "1h", startTime: cutoff - 200 * hour, endTime: cutoff },
    })
    .reply(
      200,
      bars.map(({ ms, o, c, h, l }) => ({
        t: ms,
        T: ms + hour - 1,
        i: "1h",
        s: "BTC",
        o,
        c,
        h,
        l,
        v: "2",
        n: 1,
      })),
    );

  get(
    "api.kraken.com",
    "/0/public/OHLC",
    { pair: "XBTUSD", interval: "60" },
    {
      error: [],
      result: {
        last: cutoff / 1000,
        XXBTZUSD: bars.map(({ sec, o, c, h, l }) => [Number(sec), o, h, l, c, "1", "2", 3]),
      },
    },
  );
  get(
    "api-aws.huobi.pro",
    "/market/history/kline",
    { symbol: "btcusdt", period: "60min" },
    {
      status: "ok",
      data: newest.map(({ sec, o, c, h, l }) => ({
        id: Number(sec),
        open: Number(o),
        close: Number(c),
        high: Number(h),
        low: Number(l),
        amount: 1,
        vol: 2,
        count: 3,
      })),
    },
  );
  get(
    "api.binance.com",
    "/api/v3/klines",
    { symbol: "BTCUSDT", interval: "1h" },
    bars.map(({ ms, o, h, l, c }) => [ms, o, h, l, c, "2", ms + hour - 1, "3", 4, "5", "6", "0"]),
  );
  get(
    "api.bybit.com",
    "/v5/market/kline",
    { symbol: "BTCUSDT", category: "spot", interval: "60" },
    {
      retCode: 0,
      retMsg: "OK",
      result: { category: "spot", symbol: "BTCUSDT", list: newest.map(tuple) },
    },
  );
  get(
    "www.okx.com",
    "/api/v5/market/candles",
    { instId: "BTC-USDT", bar: "1H" },
    {
      code: "0",
      msg: "",
      data: newest.map((bar, i) => [
        ...tuple(bar),
        "4",
        i === 0 || (!okxClosed && i === 1) ? "0" : "1",
      ]),
    },
  );
  get(
    "api.bitget.com",
    "/api/v3/market/candles",
    { symbol: "BTCUSDT", category: "SPOT", interval: "1H" },
    { code: "00000", msg: "success", data: bars.map(tuple) },
  );
}
