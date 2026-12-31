# Market charts and custom analysis

**Trade** opens the moving simulated practice market. The optional **Market charts** view embeds TradingView’s official free advanced-chart widget for the seven markets. No generated candles or sample numeric quotes appear in this mode. Provider loading errors remain errors; there is no simulated fallback. Symbols, data sources, delay/availability messages and standard attribution remain visible. Oil is explicitly a WTI CFD reference, S&P 500 a FOREX.com CFD reference, and gold a TradingView-calculated reference. The exchange cash-index SP:SPX and its TVC alias rejected embedding during verification; the FOREXCOM:SPX500 reference was visually verified instead.

The display-only widget uses an Expo DOM component isolated on native platforms through the SDK’s existing `@expo/dom-webview`. The native Expo-modules bridge stays disabled, no account data is passed into the widget, and no prices are extracted for caching, forecasts or order execution. The component unmounts when its route loses focus or the app enters the background.

**Practice · simulated** returns to the moving demo market with virtual funds. **Trade → Open custom analysis tools**, or **Analyse → Market outlooks & news**, opens the custom raw-feed workspace described below.

References: [TradingView widgets for apps](https://www.tradingview.com/widget-docs/getting-started/), [widget data availability](https://www.tradingview.com/widget-docs/faq/data/), [TradingView terms](https://www.tradingview.com/policies/), [Expo DOM components](https://docs.expo.dev/guides/dom-components/).

The custom workspace covers EUR/USD, GBP/USD, USD/JPY, BTC/USD, XAU/USD, WTI/USD and SPX/USD. Stars share the existing on-device watchlist with Trade. It provides quote cards, historical candles with OHLC inspection, timeframe controls, zoom/pan, news links, connection status and conditional technical scenarios.

## What works without provider access

**Try sample data** explicitly selects fixed synthetic fixtures. Every price, chart and outlook remains labelled sample. No provider requests run in this mode; sample values are not written to the provider cache. Sample mode has no fabricated news stories.

Inside the custom analysis workspace, **Provider data** is the default. With no backend URL on Android, it shows **Not connected**. With a backend but no enabled provider configuration, the API returns `503 NOT_CONFIGURED`. There is no automatic sample fallback.

Practice orders, open positions and the latest candle close use the same simulated quote. Older fixed-price positions keep their original valuation rules. Research quotes never enter the practice wallet.

The simulator and fixed samples each build one price history per instrument. The six UTC timeframes use the first open, highest high, lowest low and final close across their underlying bars. The simulator keeps up to 120 candles per timeframe. It generates older history only where the smaller bars no longer cover it. On restart it reconciles overlapping bars in earlier saves and keeps the executable quote and random sequence. The simulator rounds price observations to each instrument’s tick precision before aggregating. Regression checks compare those OHLC numbers exactly, with zero tolerance.

The simulation clock starts at a UTC timestamp and advances one second for each active timer event. Pausing, leaving all active practice views, backgrounding or closing the app freezes it. Resuming waits for a new event and preserves the saved history. Device clock changes never generate price observations. The simulated clock can therefore differ from the device time. Older saves retain all validated bars, including genuinely flat intervals. No price movement or order execution is assumed during a pause.

All sample timeframes share a fixed observation time. Sample percentage change uses the previous UTC daily close. The moving simulator reports change from its starting quote.

## Architecture

- `src/components/LiveMarkets.tsx`: optional provider-chart screen and practice entry.
- `src/components/ProviderChart.tsx` / `TradingViewWidget.tsx`: native wrapper and isolated web widget, fixed height, timeout/retry and attribution.
- `src/lib/providerCharts.ts`: explicit source/instrument mappings and fixed official URLs.

- `src/lib/marketTypes.ts`: normalized quotes, OHLC series, articles and resource states.
- `src/server/marketApi.ts`: server-only Twelve Data and Marketaux adapters. Imported only by `src/app/api/market+api.ts`.
- `src/lib/marketClient.ts`: bounded, versioned AsyncStorage cache, validation, request deduplication, timeouts and last-good-data recovery.
- `src/lib/marketProvider.tsx`: subscribed-resource loading and foreground checks. Polling stops on unmount/background, and resources are fetched automatically only after their TTL.
- `src/lib/marketAnalysis.ts`: explainable indicator rules, completed-candle checks and conditional scenarios.

`app.json` uses Expo SDK 58 `web.output: "server"` to export API routes. Android still needs a separately deployed HTTPS backend; an APK does not host this route. The existing hosted beta has not been updated with this endpoint by these local changes.

## Raw-feed access is still pending

No raw-feed accounts, paid plans, provider keys or deployment are created by this feature. The custom adapters are prepared for provider access; their presence does not grant a data licence. TradingView’s separate display widgets do not unlock raw prices, custom forecasts or news API access.

Twelve Data Basic currently allows 8 API credits/minute and 800/day, and its free offering is described for internal non-display use. Public mobile display, redistribution/caching and derived analysis require the appropriate permissions; commodity and index coverage may require additional access. Marketaux lists a free 100-request/day plan with three articles per request, but public/commercial usage must comply with its terms. A free API key alone is insufficient evidence of public-app rights.

References: [Twelve Data pricing](https://twelvedata.com/pricing), [Twelve Data terms](https://twelvedata.com/terms), [Marketaux pricing](https://www.marketaux.com/pricing), [Marketaux terms](https://www.marketaux.com/terms-and-conditions), [Expo API routes](https://docs.expo.dev/router/web/api-routes/).

When permitted access is available:

1. Configure **private server environment variables** `TWELVE_DATA_API_KEY` and/or `MARKETAUX_API_KEY`. Set `MARKET_DATA_DISPLAY_ALLOWED=1` only when the intended display, caching and analytics are permitted. The default remains disabled.
2. Verify the exact oil and index instruments and supply private `TWELVE_DATA_SYMBOLS_JSON` overrides for `WTI/USD` and `SPX/USD`. Spot oil, futures, cash indices, ETFs and CFDs differ. These two mappings intentionally have no default. The adapter rejects known stock/ETF and currency mismatches; entitlement and the remaining metadata still need verification with the provider.
3. Export and review the server bundle, then deploy to a supported server host. Preserve `/native-auth.html` and `/native-auth-return.js` when updating the existing authentication relay host. Do not upload the entire `.env.local` to EAS; it also contains unrelated authentication secrets.
4. Set the app's public `EXPO_PUBLIC_MARKET_API_URL` to the backend HTTPS origin or its full `/api/market` URL. It contains no provider credential. Web defaults to its own `/api/market` when this value is empty. Android requires this setting in its next build/update.
5. Verify one entitled instrument end to end, including market time, price precision, OHLC and news attribution, before enabling the rest.

The private gate is an operator acknowledgement, not an automated entitlement check. Never prefix a provider key with `EXPO_PUBLIC_` or import a server adapter into a screen.

## API and limits

`GET /api/market?kind=quote&symbol=EUR%2FUSD`

`GET /api/market?kind=candles&symbol=EUR%2FUSD&timeframe=1h`

`GET /api/market?kind=news&symbol=EUR%2FUSD`

Timeframes: `1m`, `5m`, `15m`, `1h`, `4h`, `1D`. Only the seven canonical symbols are accepted. Success is `{ data, cache: { hit, expiresAt } }`; failure is `{ error: { code, message } }`. Provider messages and keys are not echoed. Timeouts are ten seconds. HTTP/JSON provider rate limits are normalized to 429 and the server returns `Retry-After`.

Price and candle responses have a 15-minute cache TTL. News responses have one hour. A quote also becomes stale at 15 minutes from its market timestamp, including freshly downloaded quotes. A closed market retains its last quote with the reported session state and time. Without a session flag the app displays unknown hours. It never guesses whether a market is open from the local weekday. A failed refresh keeps a stale label on the previous value. Source staleness never bypasses the provider request budget. These are deliberately conservative polling intervals, not a real-time streaming service. A quote's source timestamp is distinct from the time the app checked it. Data is labelled reference or delayed unless a future integration can establish real-time entitlements.

Server caching is bounded to 128 entries with in-flight deduplication. Per-worker counters cap prices at 8 requests/minute and 800/day, and news at 8/minute and 100/day. **Workers, restarts and deployments do not share these counters.** Before enabling a public feed at scale, add a durable shared quota/cache and appropriate endpoint abuse controls; these local guards do not guarantee an account-wide quota or hosting budget. No paid overage or billing setup has been enabled.

The separate device cache `pipwise.market.v1` stores at most 128 entries, validates persisted/provider data, and is tied to the backend endpoint. Corruption discards only market cache data, preserving watchlists, wallet and learning progress. Failed refreshes retain and label the last good values. Connection state describes feed reachability, not the phone's overall internet connection.

## Outlook methodology

The chart overlay takes the arithmetic mean of the last seven completed closes. It omits the forming bar. The outlook engine requires at least 60 completed candles. It rejects malformed, overlapping, unordered and future bars. The server checks the provider interval when supplied. A newer cached observation takes precedence over an older response.

- [EMA20 and EMA50](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-overlays/moving-averages-simple-and-exponential) start with the arithmetic mean of the first 20 or 50 closes.
- [RSI14](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/relative-strength-index-rsi) uses Wilder smoothing over price changes. The app displays 50 for a completely flat series.
- [MACD](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/macd-histogram) subtracts the 26-period EMA from the 12-period EMA. The signal line uses a nine-period EMA of those differences. The histogram subtracts the signal from MACD.
- [ATR14](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/average-true-range-atr) starts with the mean of the first 14 true ranges. The first range uses high minus low, and later ranges account for gaps from the previous close. Wilder smoothing begins with bar 15.

Trend and momentum alignment determines a descriptive bullish, bearish or mixed state. The prior 20 bars, excluding the latest analysed bar, define conditional breakout levels. ATR describes volatility independently of direction.

For intraday series, timestamps are UTC bar opens. Analysis excludes any candle still forming when the snapshot was received, even after the device clock passes the scheduled close. Provider daily dates are chart-date anchors rather than exact exchange-session open/close instants. Daily analysis conservatively excludes the latest daily bar until session-boundary metadata is available. Daily dates shown by the UI must not be interpreted as an exact execution timestamp.

Real series become unsuitable for a current outlook after `max(3 × timeframe, 30 minutes)` from the completed period. Market closures can therefore suppress an outlook; they do not fabricate fresh data. Only explicit sample mode bypasses that freshness check.

News displays related provider-search headlines from the previous 72 hours with publisher, publication time and original HTTPS link. Entity sentiment is attached only to an appropriately matched entity and is attributed to that entity. A positive USD story is not mechanically converted into a bearish EUR/USD forecast. Article tone cannot change the technical bias. No article body is republished.

This is an uncalibrated rules engine, not a trained price-prediction model. No success probabilities, future prices, accuracy claims or causal news forecasts are invented. Backtesting, calibrated forecasts and complete fundamental coverage remain future work.

## Verification

```bash
pnpm lint
pnpm typecheck
node --test tests/*.test.cjs
pnpm exec expo export --platform web
pnpm exec expo export --platform android
```

Tests use injected clocks/storage/fetch responses and make no paid provider calls. Check sample/provider switching, shared stars, empty watchlists, every timeframe, OHLC inspection and zoom/pan on an Android phone. With an entitled test feed, additionally verify successful data, expiry, airplane-mode recovery, malformed data and quota responses. Widget interaction still needs a physical-device check. End-to-end custom raw-feed checks remain pending provider access.

Release validation on 2026-11-05 passed lint, TypeScript, all 45 regression test files, all 20 Expo Doctor checks, Android/Expo DOM export and the web/server export. SDK 58 dependencies were updated through Expo's installer and verified with a clean frozen-lockfile install. Exported API routes were executed directly; private requests require sign-in and disabled raw-feed resources return 503. Client/upload scans found no configured private credentials. The authentication return files match their sources.

The updated browser beta is deployed at https://pipwise--beta.expo.app. Live checks confirm the intended release bundle, protected account/feedback routes, unchanged OAuth return assets and disabled automatic AI/raw-feed gates. No model request or paid provider integration was activated. Physical-device interaction and live-provider checks remain pending.

The optional TradingView display was previously checked visually for all seven mapped instruments. SP:SPX and TVC:SPX rejected embedding; FOREXCOM:SPX500 is used with an explicit CFD reference label. Sign-up, profile and Chart coach actions have mocked-account regression coverage. These checks do not replace physical-device widget, picker, order gesture and real-account verification checks.

The moving demo, account details, free local studies, manual ChatGPT handoff and disabled optional photo-review adapters are documented in [ACCOUNT_AND_CHART_COACH.md](ACCOUNT_AND_CHART_COACH.md). Install the newly rebuilt Android APK for the file picker's native module and updated SDK dependencies; Metro reload alone does not update an installed native app.
## Mobile distribution and commercial use

PipWise generates its own practice candles and quotes on the device. Order fills, the sizing calculator, fees, automatic settlement, journal feedback, RSI, MACD and Bollinger studies use simulation data. The study panel excludes the developing candle. User-selected CSV and JSON files stay on the local study and replay paths. No external price API or volume series was added.

We could not establish permission to distribute TradingView market data in an ad-supported mobile product under the [TradingView policies](https://www.tradingview.com/policies/). Both test and production ad modes block the provider screen, chart links and script initialization, including direct route entry. Keep those guards unless the owner obtains applicable written rights. With ads off, the existing isolated provider display is available separately from the simulator. It never supplies order prices.

The [OANDA lot reference](https://help.oanda.com/us/en/faqs/micro-lots.htm) describes forex unit conventions. The other contracts and risk thresholds are PipWise-specific simulation rules in [the simulator guide](SIMULATOR_RULES.md). The [public Go Forex listing](https://apps.apple.com/gb/app/forex-trading-for-beginners/id915926888) informed the feature scope. PipWise uses independent exercises and calculations.

## Libraries used in the mobile upgrade

Versions and licenses below come from the installed package manifests. Retain the applicable license, copyright and notice files with distributed copies.

| Package | Version | License | Purpose |
|---|---|---|---|
| [expo-image-picker](https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/) | 58.0.10 | MIT | New system photo picker |
| [expo-image-manipulator](https://docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/) | 58.0.16 | MIT | New local resizing and conversion |
| [expo-document-picker](https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/) | 58.0.5 | MIT | Existing file selector |
| [react-native-google-mobile-ads](https://github.com/invertase/react-native-google-mobile-ads/tree/v17.6.1) | 17.6.1 | Apache-2.0 | Existing Android SDK wrapper for Learn ads and consent |

The wrapper license covers the wrapper itself. Review the separate [Google SDK terms, publisher requirements and privacy steps](REWARDED_RELEASE.md) before distribution. Local image processing and simulated studies require no paid service.
