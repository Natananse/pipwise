# Decision replay

Choose Analyse → Replay. The built-in EUR/USD example uses completed synthetic one-hour bars and works offline. The replay wallet starts with $10,000 virtual funds. All decisions, normalized bars and declarations stay in this learner's local storage. No provider, widget, AI service, portfolio or challenge account receives these files or orders.

## Try an import

In **Import CSV or JSON**, declare EUR/USD, 1m, UTC and “Synthetic test”. Choose [the synthetic CSV](fixtures/replay-synthetic-eurusd-1m.csv) or paste its contents. Confirm replacement to start with 40 visible bars. With the fixture, buying 1,000 units immediately and manually closing on the next step gives a $0.20 gross gain and $0.43404 in charges. The unrounded net is −$0.23404.

Use one of the seven supported symbols and a chart interval of 1m, 5m, 15m, 1h, 4h or 1D. The source field is your description. Every import remains **user-supplied and unverified**. The original file stays with you. The device stores the normalized copy for resuming. Restart replaces that replay's decision history. Choosing another file or switching to the example starts over with a different source.

- CSV needs the header `time,open,high,low,close`. JSON accepts an array of objects with these keys or an object containing a `candles` array.
- Provide 60–5,000 consecutive completed bars, up to 1 MiB of UTF-8. The first data row is row 1. Use positive finite decimal prices with high and low enclosing the open and close.
- Times denote **bar opens**. Use Unix seconds or milliseconds in UTC, or ISO times like `2026-01-05T09:00:00Z` (declare UTC) or `2026-01-05T12:00:00+03:00` (declare +03:00). Each ISO offset must agree with the declared zone. Convert a daylight-saving series to UTC before import.
- Replay rejects duplicates, out-of-order rows, overlaps and missing periods, including weekend gaps. Choose one continuous segment. The existing local Chart Coach study remains available for broader historical review.

## How decisions work

Play and Next candle explicitly select observation without trading. Pause, leave the screen or background the app to stop continuous observation. A restart of the app returns to the last saved step, paused. Use **Record a decision** to enter a reason before choosing a trade or a deliberate wait. While holding, choose Hold or Close on each step. The local log is saved before deriving any new chart, indicators, commentary or fills. Only visible closes count, with the same [indicator conventions](MARKET_DATA.md) as the research screen.

Orders use the next revealed opening price. Each side costs 0.02% of USD notional. Insufficient cash or a newly invalid plan at that open cancels entry. Manual levels only remind you. For a new automatic replay order, set both a stop and target. A gap through an existing level exits at the opening price. Otherwise a single touched level fills at that level. A candle touching both without a known first touch leaves the result ambiguous. The replay excludes the entire trade and its charges from the balance and closed count. A final open position has no invented fill and remains unscored. The clock moves only as candles are revealed.
