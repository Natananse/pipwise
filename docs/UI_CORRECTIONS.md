# PipWise interface corrections

[Compare the 18 screenshots](evidence/ui-correction/index.html) · [Android device checks](TRADING_ROTATION.md)

## Reference and scope

The working tree started clean at `ee614d4` on `feature/pipwise-learning-backup`. The last pre-upgrade snapshot, [17c0eed](https://github.com/Natananse/pipwise/tree/17c0eed), contains the original Trade presentation and colors. [Build 14](../assets/play-store/screenshots/build-14/01-trade.png) is an older example. Its market selector sits above the price. The later revision places the market selector below the chart and the order actions below the selector. This correction follows the later order. The supplied attachment contained text only. The before images were captured from the existing pre-correction web export.

### Appearance

- Restored the previous light surfaces, market selection treatment, stacked virtual equity, typography, chart colors, control spacing, sheets and floating tabs. New installations default to light. Explicit saved light, dark and system settings remain supported.
- Only the balance headers use the flat `#10543F` background. The former decorative gradient and stripe are gone. The green value is local to the two headers. Market and other card colors use their original roles.
- Buy and Sell retain explicit side selection and the newer review sheet. The calculator and fee exercise remain available below them. No wallet, order calculations, photo access, account data, lesson scoring or ad configuration changed.

### Navigation

- All five app destinations remain visible on the floating dock or wide rail. A full-screen chart and the software keyboard temporarily clear the menu, which returns on exit or dismissal. Sheets cover it normally. Old hint and menu preferences cannot hide it. The retained idle setting concerns the optional iOS status bar only.
- The Android app root owns the [Expo SDK 58 navigation bar](https://docs.expo.dev/versions/v58.0.0/sdk/navigation-bar/) visibility. Screen and modal entries choose icon contrast. The top status bar stays visible. The installed package targets only Android navigation bars and uses [transient system bars by swipe](https://developer.android.com/develop/ui/views/layout/immersive). No app touch overlay intercepts the system gesture.
- On Android, foreground, focus, rotation and keyboard dismissal reapply the visibility setting. SDK 58 caches repeated visibility requests. A scoped call to the deprecated but available `setVisibilityAsync` restores it on the native window after these events. Reassess this compatibility call on SDK upgrades.
- **A new Android build is needed** to include the launch configuration and verify real system controls. Expo Go can show the JavaScript interface. No release or cloud build was started.

### Exercise charts

The Progress routes use multiple chart components. The five-bar lesson used fixed-width SVG bodies. Prediction and replay needed size limits for their own zoom and plot area. The fee puzzle contained values without candle ranges. Close-only puzzles now preserve their path as lines, including dashed hypothetical segments where applicable.

| Browser check | Observed result |
|---|---|
| Lesson 17 at 390 × 844 | Rendered body width fell from 26.88 to 7.60 CSS pixels. Wicks fell from 2.88 to 1.00. English and Amharic measurements matched. |
| Lesson 17 at 320 × 640 | 5.27-pixel body and one-pixel wick. |
| Prediction before and after answering | 48 bars at 3.25 pixels, then 53 at 3.55 pixels. Both use one-pixel wicks. The unrevealed series excludes future candles from bounds, labels and indicators. |
| Answer controls | At 390 × 844 the plot ended at y=639 and the buttons began at y=682. The tab bar remained below the answers. Amharic checks at 360 × 740 and 740 × 360 also kept buttons clear. |
| Decision replay | A single Next candle action advanced 40 revealed bars to 41. Replay bodies cap at 10 dp. The main Trade renderer keeps its previous geometry. |

## Verification

- pnpm 11.20.0. Lint and typecheck passed. All 1,031 tests passed with zero failures, skips or cancellations. The suite includes navigation visibility, legacy preferences, window lifecycle, candle spacing, OHLC mapping, dojis, exercise outcomes, replay, Trade and persistence.
- Expo exported Android, iOS and web bundles plus seven API routes with advertising off. Android config introspection showed the navigation bar hidden at launch and the status bar visible.
- Tested the web exports in an isolated touch-enabled Edge session with demo data. The five tabs remained visible after scrolling, a chart tap, a 4.7-second idle period and visiting each destination. Checked full-screen entry and exit, the order sheet, portrait, landscape, a 1240 × 800 rail, compact screens and both languages.
- Android SDK, Java, ADB, emulator and a connected test phone were unavailable. Exports, browser tests and mocked lifecycle events cannot validate the Android OS gesture, button mode, keyboard, system picker, native modal, rotation, resume or manufacturer-specific behavior. The [native checklist](TRADING_ROTATION.md) covers those checks.

## Changed files

The 107 paths below include this report, the gallery and screenshots. Unmarked files were modified.

### Routes and screens (23)

- `src/app/_layout.tsx`
- `src/app/(tabs)/_layout.tsx`
- `src/app/(tabs)/analyse.tsx`
- `src/app/(tabs)/learn.tsx`
- `src/app/(tabs)/news.tsx`
- `src/app/(tabs)/practice.tsx`
- `src/app/(tabs)/profile.tsx`
- `src/app/(tabs)/top.tsx`
- `src/app/auth-callback.tsx`
- `src/app/auth.tsx`
- `src/app/backup.tsx`
- `src/app/chart-coach.tsx`
- `src/app/delete-account.tsx`
- `src/app/feedback.tsx`
- `src/app/mini-lesson.tsx`
- `src/app/onboarding.tsx`
- `src/app/presentation.tsx`
- `src/app/pro.tsx`
- `src/app/replay.tsx`
- `src/app/reset-password.tsx`
- `src/app/settings.tsx`
- `src/app/virtual-challenge.tsx`
- `src/app/walkthrough.tsx`

### Components (34)

- `src/components/AuthFlowScreen.tsx`
- `src/components/CourseCertificate.tsx`
- `src/components/design.tsx`
- Added `src/components/ExerciseCandle.tsx`
- `src/components/FloatingTabBar.tsx`
- Added `src/components/headerColors.ts`
- `src/components/InteractiveChartPlot.tsx`
- `src/components/LanguageSelector.tsx`
- `src/components/LaunchSplash.tsx`
- `src/components/LegalPage.tsx`
- `src/components/LessonActivity.tsx`
- `src/components/LessonChart.tsx`
- `src/components/LessonReading.tsx`
- `src/components/LessonTip.tsx`
- `src/components/LiveMarkets.tsx`
- `src/components/MarketDesk.tsx`
- `src/components/OrientationCoordinator.tsx`
- `src/components/PracticeChooser.tsx`
- `src/components/PracticeProgress.tsx`
- `src/components/PracticeReminder.tsx`
- `src/components/PredictionChart.tsx`
- `src/components/ProviderChart.tsx`
- `src/components/PublicCard.tsx`
- `src/components/PuzzlePlayer.tsx`
- `src/components/PuzzleShare.tsx`
- `src/components/reference.tsx`
- `src/components/ReferralCard.tsx`
- `src/components/RegistrationFields.tsx`
- `src/components/ScreenSystemBars.tsx`
- `src/components/TradePresentation.tsx`
- `src/components/TradingChart.tsx`
- `src/components/ui.tsx`
- `src/components/WeeklyTradeReview.tsx`
- `src/components/WelcomeArtwork.tsx`

### State and geometry (8)

- `src/lib/backupBoundary.tsx`
- `src/lib/chartViewport.ts`
- `src/lib/navigation.ts`
- `src/lib/theme.tsx`
- `src/lib/tradeChrome.ts`
- `src/lib/tradeTheme.ts`
- `src/lib/uiPreferencesStore.ts`
- Removed `src/lib/useNavigationVisibility.ts`

### Tests (20)

- `tests/bright-trade.test.cjs`
- `tests/chart-coach-handoff.test.cjs`
- `tests/chart-renderer.test.cjs`
- `tests/chart-viewport.test.cjs`
- `tests/display-settings.test.cjs`
- `tests/education-ui.test.cjs`
- Added `tests/exercise-charts.test.cjs`
- `tests/immersive-system-bars.test.cjs`
- `tests/keyboard-layout.test.cjs`
- `tests/landscape-components.test.cjs`
- `tests/market-mode.test.cjs`
- `tests/portrait-presentation.test.cjs`
- `tests/profile-identity.test.cjs`
- `tests/puzzle-player.test.cjs`
- `tests/root-fonts.test.cjs`
- `tests/screen-clearance.test.cjs`
- `tests/system-bars.test.cjs`
- `tests/trade-chart-presentation.test.cjs`
- `tests/trade-chrome.test.cjs`
- `tests/ui-preferences.test.cjs`

### Screenshots and gallery (19)

- Added `docs/evidence/ui-correction/after-exercise.png`
- Added `docs/evidence/ui-correction/after-lesson.png`
- Added `docs/evidence/ui-correction/after-progress.png`
- Added `docs/evidence/ui-correction/after-puzzle.png`
- Added `docs/evidence/ui-correction/after-replay.png`
- Added `docs/evidence/ui-correction/after-reveal.png`
- Added `docs/evidence/ui-correction/after-trade.png`
- Added `docs/evidence/ui-correction/amharic.png`
- Added `docs/evidence/ui-correction/before-exercise.png`
- Added `docs/evidence/ui-correction/before-lesson.png`
- Added `docs/evidence/ui-correction/before-progress.png`
- Added `docs/evidence/ui-correction/before-puzzle.png`
- Added `docs/evidence/ui-correction/before-trade.png`
- Added `docs/evidence/ui-correction/compact-scroll.png`
- Added `docs/evidence/ui-correction/fullscreen.png`
- Added `docs/evidence/ui-correction/index.html`
- Added `docs/evidence/ui-correction/landscape.png`
- Added `docs/evidence/ui-correction/order.png`
- Added `docs/evidence/ui-correction/wide.png`

### Documentation (2)

- `docs/TRADING_ROTATION.md`
- Added `docs/UI_CORRECTIONS.md`

### App configuration (1)

- `app.json`
