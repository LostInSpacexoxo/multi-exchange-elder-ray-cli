import { cutoff, mockMarkets } from "./fixtures.js";

Date.now = () => cutoff + 5000;
mockMarkets({
  coinbaseStatus: process.env.MOCK_FAILURE ? 503 : 200,
  warmup: process.argv[1].endsWith("live.js") ? 12 : 0,
});
