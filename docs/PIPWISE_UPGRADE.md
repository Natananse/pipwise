# PipWise implementation checklist

See [screenshots and native PNGs](evidence/README.md), the [file inventory](evidence/CHANGED_FILES.md) and the [60-second demo](#60-second-demo). For the later free release, [build 14 verification](FINAL_RELEASE_STATUS.md) supersedes the preliminary SDK, version, hosting and packaging checks below.

The local starting point was main at 01cfb32. The branch already included shared simulated bars, per-side fees, manual exits, closed metrics and shuffled quiz choices. Remaining defects included an entry-price fallback for missing marks, fabricated flat history on resume, account-local storage gaps and incomplete review invalidation. Version fields, Android identity, signing and deployment settings stay unchanged.

- [x] Accuracy and scoped storage. Check simulator, risk, orders, history, providers, migration and unavailable services.
- [x] Analyse fee challenge. Two isolated examples, restored attempts and invitations.
- [x] First session and 83 bilingual activities. Keep nine chapters and stable progress.
- [x] Daily practice, replay and Progress. Keep all practice wallets separate.
- [x] Portfolio journal, offline review and optional consent-based coach.
- [x] Virtual challenge with immutable rules, rollover and breach records.
- [x] Local sharing, links, captions and presentation.
- [x] Run local verification and document remaining device checks, release limits and a five-person study plan.

The original upgrade phase used fixtures and disposable data. See the [release guide](GOOGLE_PLAY_RELEASE_CONTENT.md) for later builds and hosting changes.

## Phase 1

- `src/lib/simulator.ts`, `orderRisk.ts`, `OrderBottomSheet.tsx` and Portfolio distinguish missing marks from unchanged quotes. Cash and closed results stay available. `tests/simulator.test.cjs` uses independent USD fixtures with tolerance 1e-8. The order harness tests edits, side and instrument changes and double confirmation.
- `demoMarket.ts` freezes on inactivity. All six UTC intervals and seven instruments, including pauses up to eight hours, passed local fixture checks. `marketClient.ts`, `marketAnalysis.ts` and the server use provider timestamps. No permitted provider feed was configured for a live check.
- `src/lib/learnerStorage.ts` keeps legacy originals, stages an owned v2 copy, validates readback, then activates it. It retries pending migration and blocks damaged active wallets. Legacy owner priority is the saved profile ID, verified restored session without a demo flag, then demo. Only language and setup choices seed other scopes. Deletion covers the current scope and its owned legacy data. Regression cases cover missing legacy wallets, rollback of pending ownership, late writes across account changes and queued saves during deletion. A missing prior wallet cannot silently become a fresh $10,000 balance.
- `PuzzlePlayer.tsx`, `puzzles.ts`, `practiceLog.ts`, `learnerRecord.ts` and `tests/puzzles.test.cjs` cover two simulated fee outcomes, displayed order, stable first answers, retry, write failure and restart. **Trade → Price went up. Did I profit?** and **Learn → Price went up. Did I profit?** open Analyse. For a specific exercise use **Analyse → More & codes → Challenge code → Open code** with PW21 or PW51. The compact layout reserves space for the tab bar. Feedback scrolls into view once per new answer. Reduced motion renders the breakdown immediately. Five candles retains existing answers and varies after a completed set. Local chart studies are free. Photo controls appear only when a free review provider is available for the signed-in account.

## Phase 2 and 3 checkpoints

- [x] `walkthrough.tsx`, `walkthrough.ts`, `CashExplainer.tsx` and Trade personalize the first market, preserve the last pick and guide an explicit fill and manual close in an isolated tutorial. Independent cash and action-order fixtures pass for all seven markets. Settings keeps onboarding editable. The sign-in callout distinguishes a new demo and remaining balance.
- [x] **Trade → ⓘ (About this practice) → Guided first trade → Review tutorial order → Confirm virtual buy or sell → What happened to my cash?** The tutorial and cash view offer 12 contextual tips without unlocking course credit. **Change goals** opens Settings.
- [x] **Learn → Start lesson 1** or **Continue**. Switch with **አማርኛ** or **English**. All 83 IDs in nine chapters have English and draft Amharic activities, feedback and extended readings. The 35 selection, 38 numerical, four chart, five self-review and one ordering activities are in `lessonExercises.ts`. `lessonAttempts.ts`, `lessonProgress.tsx`, `LessonActivity.tsx`, `LessonChart.tsx`, `LessonTip.tsx`, `mini-lesson.tsx` and `learn.tsx` preserve unlocked progress and separate contextual practice. Course accuracy excludes reflections and reviews of migrated completions. **Read more** after answering opens `LessonReading.tsx` with `lessons.ts` or the corresponding `readingsFoundations.ts` and `readingsPractice.ts` texts. There are 23 searchable glossary entries. Tests in `education-ui.test.cjs`, `lesson-exercises.test.cjs` and `readings.test.cjs` cover switching languages, stable IDs, grading and font coverage. Chrome rendered and graded the first lesson in Amharic. Fluent review and full device layout checks remain.
- [x] **Analyse → Daily challenge** or **More & codes → Extra practice**. `dailyPuzzles.ts`, `practiceLog.ts`, `PracticeChooser.tsx`, `learningEvents.ts` and `PracticeProgress.tsx` cover 34 simulated exercises, personal best, learning report, achievements and first attempts. The fixed v1 list rotates by UTC epoch day modulo list length. Local refresh time is shown under More & codes. Unfinished dailies stay on the original question. Puzzle first answers, lesson checks and journal reflections count once per UTC day. Retries retain the initial answer. Only public scenario codes survive setup redirects.
- [x] **Analyse → Replay → Import CSV or JSON** uses a separate saved ledger and locally imported data. Invalid rows identify the problem. A cancelled selection retains the prior file. Stale saves in one app instance cannot replace a newer session. Exact fee amounts are visible in the decision history. See [replay format and fill rules](REPLAY.md) and [synthetic CSV](fixtures/replay-synthetic-eurusd-1m.csv). Manual and automatic exits, incomplete data, candle visibility and ambiguous outcomes are covered by the test suite.

## Phases 4–6

- **Trade → order form → optional plan → Review → Confirm → View open position → Close position → Confirm close → Journal.** The plan snapshot travels with the order. `TradeJournal.tsx`, `tradeJournal.ts` and `tradeCoach.ts` provide local reflection, deletion, search, filters, explanations and a rolling seven-day review. Missing and skipped responses are separate. Deleting private content preserves the financial record. Optional AI uses the existing server, quota and sign-in gates. After a deliberate preview and consent it can choose vetted wording using side and outcome category. Prices and notes remain local. `tests/trade-journal.test.cjs` and `tests/trade-coach-screen.test.cjs` use mocks.
- **Progress → Explore virtual challenge** or **Trade → About this practice → Virtual challenge**. `virtualChallenge.ts`, `challengeStore.ts` and `virtualChallengeProvider.tsx` keep independent virtual accounts, loss evidence and archived runs. See [rules and rollover](VIRTUAL_CHALLENGE.md). An exposed account keeps the simulated clock running across foreground tabs. Stale order prices and invalid marks block execution. If restoration misses prices beyond its first 120 buffered events with exposure, the run suspends for archive and reset unless an earlier breach was established. There are no real funds, prizes or broker orders.
- **Analyse → answer → Challenge a friend** previews a public exercise. **More & codes** accepts its four-character code. Installed links use `pipwise://puzzle?code=PW21`. **Present this puzzle** supports a manual reveal and a 20-second PW21 demonstration. **Progress → Preview my learning report** is opt-in after two completed exercises including a correct first answer. See [recording captions and private key](PIPWISE_MARKETING.md).
- `PublicCard.tsx`, `cardLayout.ts`, `cardExport.ts`, `presentation.ts` and `tests/cards.test.cjs` isolate the public data, test both layouts and verify reveal timing. Example artwork in [portrait](evidence/PipWise-PW21-portrait.png) and [square](evidence/PipWise-PW21-square.png) came directly from the installed Android debug app. The system share sheet was opened and dismissed without sending. A single SVG text span keeps the public code intact on Android. Expo Sharing is loaded on demand on Android. New native builds are required for that module. Android sends the image alone. The caption is selectable for copying and text sharing is a separate option. No permission for contacts or gallery access was added.

## Phase 7 checks

Local verification on 13 December 2026 used Expo SDK 58 and pnpm 11.20.0. The new packages are `expo-sharing` and `@expo-google-fonts/noto-sans-ethiopic`. No changes to the app ID, versions, EAS profiles or credentials. A later update removed the mobile billing SDK and paywall. The table below records the earlier upgrade checks. See [beta settings](BETA_TESTING.md).

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Passed using the existing pnpm version. Only the pnpm lockfile is present. |
| `pnpm test` | 757 passed, 0 failed, 0 skipped, 0 cancelled. Earlier test harness and scroll reference type errors were corrected before the final rerun. |
| `tests/market-session.test.cjs` | A virtual buy stayed open for 7,261 price events across UTC midnight and a restore. Independent equity checks passed at each event. All 42 series stayed at 120 candles and the account retained 64 recent marks. |
| `pnpm typecheck` | Passed, no diagnostics. |
| `pnpm lint` and `pnpm exec expo lint --no-cache` | Passed, no warnings or errors. |
| `pnpm beta:check --profile production --platform android` | Passed local checks. The command does not contact account or deployment services. |
| `git diff --check` | Passed. |
| Bundled font inspection | The font contains all 186 distinct Ethiopic characters found across the final course, glossary, captions and related UI. This checks glyph availability only. |
| Card rendering | The 34 public codes produced 68 PNG files. The local SVG renderer used Manrope for sans-serif. All 1,059 text labels cleared the 52 px outer margin and one another. Both dimensions and the ZIP were verified. The local export is in `.expo/PipWise-cards.zip`, outside version control. Device fonts may differ. |
| `pnpm exec expo export` | Android, iOS and web JavaScript and assets exported with one Metro worker and dotenv loading disabled. These are local bundle checks. |
| Web | Local HTTP checks returned 200 on 20 routes. Chrome at 412 × 880 exercised offline onboarding, PW21 and PW51, a retry, reveal, both card downloads, English and Amharic grading, a CSV replay round trip, a tutorial trade, a standard trade, a saved reflection and a separate virtual challenge round trip. |
| Android debug | Offline Gradle `:app:assembleDebug` for x86_64 passed in 4m 44s. Installed on a disposable Android 17 emulator in airplane mode with a local Metro connection. Tested `pipwise://puzzle?code=PW21`, answer lock, follow-up, cold restore, portrait and landscape, 360 dp and 411 dp widths, 130% text, reduced motion, native PNG export and dismissing the share sheet. |
| Android replay | Android Downloads originally disabled the sample CSV under `text/comma-separated-values`. After adding that type, the picker accepted the file, showed its name and loaded 40 one-minute candles. After Next candle and a Home / Recents cycle, 41 candles remained visible at 09:41 UTC. |
| Android configuration | The existing generated Android tree builds a debug APK for `io.pipwise.app` with version code 1. An isolated Expo prebuild using the SDK 58 template matched the configured code 4, app ID, pipwise scheme and removal rules for storage and overlay permissions. Check the merged manifest and final remote version on a fresh release build. No native source or version fields were edited. |
| `pnpm dlx expo-doctor` and `pnpm exec expo install --check` | Doctor passed 19 of 20. Its version check and the online Expo check flagged 17 packages including Expo 58.0.23 and React Native 0.88.1. All 17 were in the starting lockfile with unchanged manifest entries. Neither new dependency was flagged. The SDK update was kept separate from the requested feature work. |
| `pnpm peers check` | Failed on an existing dependency mismatch. Neon Auth 0.8.2 pins `@better-fetch/fetch` 1.3.2. Better Auth core and OAuth provider 1.7.15 request 1.3.3. The existing authentication dependencies were preserved without forcing an override. |

The simulator and tutorial, all public puzzles, built-in replay and virtual account use generated examples. Replay imports are unverified data supplied locally by the learner. Raw provider and indicator behavior was tested with fixtures. No market data in this report was verified against a live provider. The optional external chart is for display only. Offline review uses saved simulated orders. Network tests use mocks including authentication, deletion, billing and coach selection. No models or billing providers were called.

The first emulator connection failed because its default development server address was unreachable in airplane mode. The test used an adb reverse connection to local Metro. Browser testing also exposed SVG attribute warnings and an empty error string rendered as a text node on the guided trade screen. Both were fixed and the tutorial retested. The debug app showed the expected development warning when the emulator deliberately disabled animations.

## Proposed five-person usability study

Recruit five people new to simulated trading. Use one disposable demo profile per participant. Get consent for observation and use no personal financial information. Give no hints during the first pass.

1. Ask each person to start free practice and find “Price went up. Did I profit?” Record elapsed seconds and any hesitation on the first screen.
2. Ask them to pick an answer, read the result, and explain in their own words where the money went. Record whether they notice both fees before opening the arithmetic.
3. Observe whether they choose another question voluntarily. Ask them to solve the five-pip problem unaided, explain the sign and identify both costs. Target at least four of five correct explanations. Record their reasoning separately from a lucky correct tap.
4. Ask them to open and manually close one small virtual order, locate the result, explain the change in cash and find the review. Record any confusion between the tutorial and practice funds.
5. Ask what they would share and why. Let them open a preview and cancel. Record whether they voluntarily chose to share, separately from opening the sheet. Do not send anything.

For each participant P1–P5 record the device, font size, completion times, first hesitation, two-fee explanation, independent follow-up, voluntary retry, manual close, review found and sharing choice. No participants have been tested for this report.

## Installed-build and store checklist

- Repeat on physical hardware, including an inexpensive 360 dp Android device and a common larger phone at normal and large font scales, both orientations. Include keyboard, TalkBack order, reduced motion, Amharic wrapping, RTL navigation, safe areas, back gestures and restart during an order. Repeat file picker, cancellation, share sheet and dimension checks on Android and iOS devices.
- Restore a prior signed-in installation and a demo installation with disposable records, then check account switching, cold launch offline, return from background across UTC midnight, wrong-password handling, verification and recovery while a puzzle link is pending. Validate owned data deletion in app and on the web in a disposable environment. Confirm native scheme registration, Expo project, signing and remote version state before building.
- Verify access credentials for reviewers, rate limits, an authorized provider feed and source timestamps. Configure and verify production credentials separately. Check deployed privacy and deletion URLs, OAuth return page and Neon trusted domains. No live service was exercised.
- Review store disclosures for account information, optional feedback, selected coach images and the optional trade category sent to the coach. Practice ledgers, parsed replay files, notes, learning events and preferences stay on this device in local storage. Public puzzle shares are fictional. Learning report sharing requires an explicit action. Review the unencrypted local storage wording, deletion and retention. Have a fluent reviewer check Amharic. Identify which languages cover navigation and which cover the course. Capture new installed-build screenshots with synthetic examples and no private data. Release decisions remain with the owner.

## 60-second demo

- **0–8 s** Start demo and open the Trade invitation. Point out the simulated source and two 0.02% fees.
- **8–20 s** Choose +$0.20, then show the arithmetic. The move earned 20¢, but the two fees cost about 43¢.
- **20–30 s** Try the five-pip example and choose +$0.07. Open the public preview and close it.
- **30–40 s** Open a prepared tutorial position. Show reserved funds, cash and the manual close confirmation.
- **40–50 s** Open Portfolio → Journal on a prepared virtual trade. Show both fees and the optional plan reflection.
- **50–60 s** Advance one candle in Replay, then show Progress and the separately funded virtual challenge.
