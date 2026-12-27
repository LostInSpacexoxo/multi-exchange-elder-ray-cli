if (process.env.RUN_LIVE_TESTS !== "1") {
  console.log("SKIP public production reads require RUN_LIVE_TESTS=1");
} else {
  const { scan } = await import("../dist/index.js");
  const { rows, candleStart, candleEnd } = await scan();
  for (const row of rows) {
    if ("error" in row) {
      console.log(`FAIL ${row.venue} ${row.error}`);
      process.exitCode = 1;
    } else if (
      !candleStart ||
      Date.parse(candleEnd) > Date.now() ||
      ![row.ema, row.bullPower, row.bearPower].every(Number.isFinite) ||
      row.bullPower < row.bearPower
    ) {
      console.log(`FAIL ${row.venue} invalid closed candle or powers`);
      process.exitCode = 1;
    } else {
      console.log(
        `PASS ${row.venue} ${row.market} ${candleStart} bull=${row.bullPower} bear=${row.bearPower}`,
      );
    }
  }
}
