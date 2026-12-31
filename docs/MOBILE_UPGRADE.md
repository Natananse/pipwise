# PipWise mobile upgrade review

Implemented locally on `feature/pipwise-learning-backup` from baseline `17c0eed`. No release, paid service, production account change, real order or live ad request was made. Only the existing simulation and local demo data were exercised.

[Open the screenshot gallery](evidence/mobile-upgrade/index.html) · [Changed files](MOBILE_CHANGED_FILES.md) · [Simulator rules and calculations](SIMULATOR_RULES.md) · [Production checklist](MOBILE_RELEASE_CHECKLIST.md)

## What changed

### 1. Appearance and navigation

- Trade and the other four tabs use matching navy, cool gray and white surfaces. Light, dark and system preferences are saved. The original dark and light preferences remain readable. Price movement and outcomes retain direction colors and text or arrows.
- The header presents equity, the current instrument, a single prominent quote and the simulation label. Sell and Buy stay in a dedicated action row. The fee exercise is a learning shortcut below the chart. Changing sides opens a draft and requires review before submission.
- The mobile dock and wide rail start closed. Tap or swipe up from the handle. Selection, downward swipe, outside tap or four idle seconds dismiss the menu. Interacting or focusing on it pauses dismissal. Outside presses are consumed. The gesture listener stays on the handle and menu, away from chart gestures.
- Settings includes Always show navigation. Native screen readers pin it automatically. React Native Web reports a screen reader in every browser, so web uses a focusable Show navigation button and the saved setting. The immersive setting still controls the operating system bars separately.

### 2. Images and privacy

- Chart Coach separates Photos, Files and candle-only import. Images preview locally in demo mode and without a review provider. A selected file never initiates a connected review. The user can replace or remove it and can still prepare the text-only ChatGPT prompt. ChatGPT attachments are manual.
- PNG, JPEG and WebP are identified by signature, with decode errors surfaced in the preview. Chart images are limited to 3 MiB and data to 1 MiB. For larger selections up to 12 MiB and compatible HEIC or AVIF files, the app attempts local JPEG conversion or downscaling to 1,800 pixels on the long edge. If conversion fails, the user can export a smaller image. Files with no usable size are rejected.
- Editing the study or changing owners invalidates stale work. Existing provider availability, authentication, explicit one-use consent, limits and server-side validation still apply to connected review.
- Profile photos use their own picker and local save path. A JPEG thumbnail of at most 384 pixels and 512 KiB stays in the owner's scoped storage. Removal clears its content. Owner cleanup includes this key. Photos are excluded from practice backups and review payloads. Local practice storage is not encrypted.

### 3. Trading simulation

- Added contract-aware lot presets, manual decimal entry, steps and bounded leverage. FX uses 100,000 base units per lot and 0.01 steps. BTC, gold, oil and index practices have separate contracts. The simulator keeps full-precision quantities and reads existing nonstandard positions without rounding them to the new grid.
- The ticket shows exposure, margin, both fees, cash, equity, available margin and stop risk. Review invalidates after edits. Confirmation uses current marks and prevents duplicate submission. USD/JPY converts at the applicable mark. The sizing calculator rounds down for both risk and available margin, without submitting orders.
- Existing reminders remain manual. New trades can opt into simulated exits. The first eligible quote fills the exit at its actual mark, including gaps. A margin warning at 100% and oldest-leveraged-position-first stop-out at 50% are PipWise rules. They apply only with new leveraged positions. Pricing pauses during settlement and retry. No background price path is invented.
- The guide, replay and challenge retain 1:1 exercise rules. The journal distinguishes gross and net results, fees, exit reason and available plan evidence, with a relevant exercise or lesson. Updated the saved-wallet and backup validators, including compatibility tests.

### 4. Education, ads and data rights

- All 83 core lessons stay free. English and Amharic lesson and glossary changes cover exposure, margin and automatic exits. Chart tools now offers an optional Advanced practice panel with RSI, MACD and Bollinger Bands based on completed simulated candles. No volume series was added.
- Android Learn can show one attributed native placement between completed groups after the first session. The optional post-lesson reward unlocks an extra practice problem once. It grants no currency, credit, leaderboard progress or trading benefit. Consent, privacy choices, no fill and dismissal are handled separately from course completion.
- Preview uses Google's sample identifiers. Store profiles default to off. Expo Go, web and iOS have no ad placement. Production needs a separate explicit approval and configuration. No production credentials are bundled in the test configuration.
- [TradingView terms](https://www.tradingview.com/policies/) did not establish commercial mobile distribution rights. Ad-enabled builds block entry, embedding and script loads, including direct navigation. Practice candles remain explicitly simulated. See [market sources](MARKET_DATA.md) and the [ad implementation and disclosures](REWARDED_RELEASE.md).

## Worked acceptance fixture

A $10,000 virtual wallet buys 0.10 lot EUR/USD at 1.10000 and exits at 1.10100. The fixed fixture uses 10,000 EUR. Screenshots show a moving demo quote and therefore have different values.

| USD | 1:10 | 1:20 |
|---|---:|---:|
| Entry exposure | 11,000 | 11,000 |
| Reserved margin | 1,100 | 550 |
| Opening fee | 2.20 | 2.20 |
| Free margin at entry | 8,897.80 | 9,447.80 |
| Gross profit | 10.00 | 10.00 |
| Closing fee | 2.202 | 2.202 |
| Net profit | 5.598 | 5.598 |
| Displayed ending balance | **10,005.60** | **10,005.60** |

## Verification

| Check | Observed result |
|---|---|
| pnpm 11.20.0 and SDK 58 | Frozen lockfile install succeeded after refreshing generated dependencies. Expo Doctor passed 20 of 20 checks. |
| `pnpm lint` and `pnpm typecheck` | Both exited successfully. Final lint had no warnings. |
| `pnpm test` | 1,019 passed. Zero failures, skips or cancellations. Includes legacy data, owner isolation, backup validation, order math, USD/JPY, gaps, restart, failed writes, duplicate actions, picker paths, education and ad events. |
| `pnpm exec expo export --platform all` | Android, iOS, web and seven server routes exported. Ran with ads off and with Android preview test settings. The Android test plugin warned about the missing iOS app ID during the combined export. Autolinking excludes the SDK on iOS. The iOS store config resolves to off. |
| Android configuration | Expo config introspection confirmed the official Android sample app ID, delayed measurement and removal directives for broad media, storage, camera and microphone permissions. Store-mode introspection returned zero Google Ads metadata entries. No final merged APK manifest was available. |
| `pnpm beta:check --profile preview` | The local preflight passed with the repository's documented public release settings supplied to the process. No remote accounts or services were verified. |
| Browser QA | Checked 320 × 640, 390 × 844, 430 × 932, 844 × 390 and 1240 × 800. Verified expanded and hidden navigation, swipes, dismissal, tab selection, full-screen rotation and exit, English, Amharic, both appearances and a zero-position draft before offline Sell confirmation. |
| Picker and calculator QA | Browser cancel released the picker. Preview, remove, data selection and local study ran in demo mode. Profile photo content saved to the demo key and cleared on removal. A $50 risk budget with a 0.005 EUR/USD stop distance produced 0.09 lots and estimated risk of $48.90 at the captured price. |
| Simulated ad and account tests | Mocked native callbacks exercised consent, test success, no fill, failure, cancellation and repeat rewards. Mocked signed-in sessions covered ownership and stale responses. No native impression, earnings, consent decision by a real user or remote customer session was tested. |

## Remaining verification and limitations

- No Android SDK, connected emulator or native device was available. The gallery contains browser captures and a Build 14 reference. System pickers, actual hardware rotation, soft keyboard, TalkBack, VoiceOver, large-text layouts, native UMP, AdChoices and earned rewards still need device QA. The automated suite covers several of these with mocked platform events.
- No EAS binary was built or submitted. Bundle exports and config inspection cannot establish that a signed binary starts correctly. Check the merged manifest and test inventory on the actual preview APK.
- Legacy replay and challenge setup still contain some English-only copy. The new bilingual content should receive a native-speaker review before release.
- If a device loses both a triggering quote and its wallet write before either reaches storage, only the last durable state can be restored. The app pauses and retries failed settlement while it remains open.
- Existing cloud installations need the matching backup validator before syncing new positions. No backend deployment or production-data migration was performed.
