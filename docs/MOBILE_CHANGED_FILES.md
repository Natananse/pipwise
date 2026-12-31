# PipWise mobile upgrade file inventory

Compared with `17c0eed` on `feature/pipwise-learning-backup`. The local working tree has 188 paths in this review, including 139 modified, 46 new and 3 removed. Generated dependencies, logs and bundle output are excluded.

[Review summary](MOBILE_UPGRADE.md) · [Screenshot gallery](evidence/mobile-upgrade/index.html) · [Owner checklist](MOBILE_RELEASE_CHECKLIST.md)

The two season ad files and the lesson unlock component were removed along with the course gate. See `src/ads` for the optional Learn placements.

## Screens and routing (25)

| Change | Path |
|---|---|
| Modified | `src/app/_layout.tsx` |
| Modified | `src/app/(tabs)/_layout.tsx` |
| Modified | `src/app/(tabs)/analyse.tsx` |
| Modified | `src/app/(tabs)/learn.tsx` |
| Modified | `src/app/(tabs)/news.tsx` |
| Modified | `src/app/(tabs)/practice.tsx` |
| Modified | `src/app/(tabs)/profile.tsx` |
| Modified | `src/app/(tabs)/top.tsx` |
| Modified | `src/app/auth-callback.tsx` |
| Modified | `src/app/auth.tsx` |
| Modified | `src/app/backup.tsx` |
| Modified | `src/app/chart-coach.tsx` |
| Modified | `src/app/delete-account.tsx` |
| Modified | `src/app/disclaimer.tsx` |
| Modified | `src/app/feedback.tsx` |
| Modified | `src/app/mini-lesson.tsx` |
| Modified | `src/app/onboarding.tsx` |
| Modified | `src/app/portfolio.tsx` |
| Modified | `src/app/presentation.tsx` |
| Modified | `src/app/pro.tsx` |
| Modified | `src/app/replay.tsx` |
| Modified | `src/app/reset-password.tsx` |
| Modified | `src/app/settings.tsx` |
| Modified | `src/app/virtual-challenge.tsx` |
| Modified | `src/app/walkthrough.tsx` |

## Components (39)

| Change | Path |
|---|---|
| New | `src/components/AdvancedIndicators.tsx` |
| Modified | `src/components/AuthFlowScreen.tsx` |
| Modified | `src/components/BottomSheet.tsx` |
| Modified | `src/components/CashExplainer.tsx` |
| Modified | `src/components/CourseCertificate.tsx` |
| Modified | `src/components/design.tsx` |
| Modified | `src/components/FloatingTabBar.tsx` |
| Modified | `src/components/LanguageSelector.tsx` |
| Modified | `src/components/LaunchSplash.tsx` |
| Modified | `src/components/LegalPage.tsx` |
| Modified | `src/components/LessonActivity.tsx` |
| Modified | `src/components/LessonReading.tsx` |
| Removed | `src/components/LessonSeasonUnlock.tsx` |
| Modified | `src/components/LessonTip.tsx` |
| Modified | `src/components/LiveMarkets.tsx` |
| New | `src/components/LotControls.tsx` |
| Modified | `src/components/MarketDesk.tsx` |
| Modified | `src/components/OrderBottomSheet.tsx` |
| Modified | `src/components/OrientationCoordinator.tsx` |
| New | `src/components/PositionCalculator.tsx` |
| Modified | `src/components/PracticeChooser.tsx` |
| Modified | `src/components/PracticeProgress.tsx` |
| Modified | `src/components/PracticeReminder.tsx` |
| Modified | `src/components/ProviderChart.tsx` |
| Modified | `src/components/PublicCard.tsx` |
| Modified | `src/components/PuzzlePlayer.tsx` |
| Modified | `src/components/PuzzleShare.tsx` |
| Modified | `src/components/reference.tsx` |
| Modified | `src/components/ReferralCard.tsx` |
| Modified | `src/components/RegistrationFields.tsx` |
| Modified | `src/components/RiskRing.tsx` |
| Modified | `src/components/ScreenSystemBars.tsx` |
| Modified | `src/components/TradeJournal.tsx` |
| Modified | `src/components/TradePresentation.tsx` |
| Modified | `src/components/TradingChart.tsx` |
| Modified | `src/components/TradingViewWidget.tsx` |
| Modified | `src/components/ui.tsx` |
| Modified | `src/components/WeeklyTradeReview.tsx` |
| Modified | `src/components/WelcomeArtwork.tsx` |

## Trading, storage, navigation and learning logic (31)

| Change | Path |
|---|---|
| Modified | `src/lib/backupBoundary.tsx` |
| Modified | `src/lib/chartUploads.ts` |
| New | `src/lib/contracts.ts` |
| Modified | `src/lib/dailyPuzzles.ts` |
| Modified | `src/lib/demoMarket.ts` |
| Modified | `src/lib/glossary.ts` |
| Modified | `src/lib/learningEvents.ts` |
| Modified | `src/lib/learningPlan.ts` |
| Modified | `src/lib/legal.ts` |
| Modified | `src/lib/lessonAttempts.ts` |
| Modified | `src/lib/lessonExercises.ts` |
| Modified | `src/lib/lessons.ts` |
| Modified | `src/lib/marketAnalysis.ts` |
| Modified | `src/lib/navigation.ts` |
| Modified | `src/lib/orderRisk.ts` |
| Modified | `src/lib/progressSync.ts` |
| Modified | `src/lib/providerCharts.ts` |
| Modified | `src/lib/readingsFoundations.ts` |
| Modified | `src/lib/readingsPractice.ts` |
| Modified | `src/lib/simulator.ts` |
| Modified | `src/lib/theme.tsx` |
| Modified | `src/lib/tradeChrome.ts` |
| New | `src/lib/tradeLabels.ts` |
| Modified | `src/lib/tradeTheme.ts` |
| Modified | `src/lib/translations.ts` |
| Modified | `src/lib/uiPreferencesStore.ts` |
| New | `src/lib/useNavigationVisibility.ts` |
| Modified | `src/lib/virtualChallenge.ts` |
| Modified | `src/lib/walkthrough.ts` |
| Modified | `src/lib/walletPersistence.ts` |
| Modified | `src/lib/workspace.tsx` |

## Learn advertising (6)

| Change | Path |
|---|---|
| New | `src/ads/CompletedChapters.tsx` |
| New | `src/ads/learningAds.android.ts` |
| New | `src/ads/learningAds.ts` |
| New | `src/ads/LessonBonus.tsx` |
| Removed | `src/ads/seasonAd.android.ts` |
| Removed | `src/ads/seasonAd.ts` |

## Automated tests (43)

| Change | Path |
|---|---|
| Modified | `tests/auth-screen.test.cjs` |
| Modified | `tests/beta-config.test.cjs` |
| Modified | `tests/bright-trade.test.cjs` |
| Modified | `tests/chart-coach-handoff.test.cjs` |
| Modified | `tests/chart-loading.test.cjs` |
| Modified | `tests/chart-rotation.test.cjs` |
| Modified | `tests/chart-uploads.test.cjs` |
| Modified | `tests/demo-market.test.cjs` |
| Modified | `tests/display-settings.test.cjs` |
| Modified | `tests/education-ui.test.cjs` |
| Modified | `tests/immersive-system-bars.test.cjs` |
| Modified | `tests/keyboard-layout.test.cjs` |
| Modified | `tests/landscape-components.test.cjs` |
| Modified | `tests/languages.test.cjs` |
| Modified | `tests/learner-storage.test.cjs` |
| New | `tests/learning-placements.test.cjs` |
| Modified | `tests/learning-plan.test.cjs` |
| Modified | `tests/lesson-seasons.test.cjs` |
| New | `tests/leveraged-practice.test.cjs` |
| Modified | `tests/market-analysis.test.cjs` |
| Modified | `tests/market-mode.test.cjs` |
| Modified | `tests/onboarding-persistence.test.cjs` |
| Modified | `tests/order-rotation.test.cjs` |
| Modified | `tests/portfolio.test.cjs` |
| Modified | `tests/portrait-presentation.test.cjs` |
| Modified | `tests/practice-screens.test.cjs` |
| Modified | `tests/profile-identity.test.cjs` |
| Modified | `tests/progress-summary.test.cjs` |
| Modified | `tests/provider-charts.test.cjs` |
| Modified | `tests/puzzle-player.test.cjs` |
| Modified | `tests/risk-ring.test.cjs` |
| Modified | `tests/root-fonts.test.cjs` |
| Modified | `tests/screen-clearance.test.cjs` |
| Modified | `tests/season-ad.test.cjs` |
| Modified | `tests/simulator.test.cjs` |
| Modified | `tests/system-bars.test.cjs` |
| Modified | `tests/trade-chart-presentation.test.cjs` |
| Modified | `tests/trade-chrome.test.cjs` |
| Modified | `tests/trade-journal.test.cjs` |
| Modified | `tests/trading-layout.test.cjs` |
| Modified | `tests/ui-preferences.test.cjs` |
| Modified | `tests/walkthrough.test.cjs` |
| Modified | `tests/wallet-persistence.test.cjs` |

## Screenshots and gallery (27)

| Change | Path |
|---|---|
| New | `docs/evidence/mobile-upgrade/amharic-ticket.png` |
| New | `docs/evidence/mobile-upgrade/amharic.png` |
| New | `docs/evidence/mobile-upgrade/analyse.png` |
| New | `docs/evidence/mobile-upgrade/before.png` |
| New | `docs/evidence/mobile-upgrade/buy.png` |
| New | `docs/evidence/mobile-upgrade/calculator.png` |
| New | `docs/evidence/mobile-upgrade/compact.png` |
| New | `docs/evidence/mobile-upgrade/dark.png` |
| New | `docs/evidence/mobile-upgrade/dock.png` |
| New | `docs/evidence/mobile-upgrade/edit-photo.png` |
| New | `docs/evidence/mobile-upgrade/filled.png` |
| New | `docs/evidence/mobile-upgrade/fullscreen.png` |
| New | `docs/evidence/mobile-upgrade/index.html` |
| New | `docs/evidence/mobile-upgrade/landscape.png` |
| New | `docs/evidence/mobile-upgrade/large.png` |
| New | `docs/evidence/mobile-upgrade/learn-light.png` |
| New | `docs/evidence/mobile-upgrade/learn.png` |
| New | `docs/evidence/mobile-upgrade/lesson.png` |
| New | `docs/evidence/mobile-upgrade/local-preview.png` |
| New | `docs/evidence/mobile-upgrade/lot-ticket.png` |
| New | `docs/evidence/mobile-upgrade/profile.png` |
| New | `docs/evidence/mobile-upgrade/progress.png` |
| New | `docs/evidence/mobile-upgrade/rail.png` |
| New | `docs/evidence/mobile-upgrade/review.png` |
| New | `docs/evidence/mobile-upgrade/studies.png` |
| New | `docs/evidence/mobile-upgrade/trade.png` |
| New | `docs/evidence/mobile-upgrade/wide.png` |

## Documentation (8)

| Change | Path |
|---|---|
| Modified | `docs/GOOGLE_PLAY_RELEASE_CONTENT.md` |
| Modified | `docs/MARKET_DATA.md` |
| New | `docs/MOBILE_CHANGED_FILES.md` |
| New | `docs/MOBILE_RELEASE_CHECKLIST.md` |
| New | `docs/MOBILE_UPGRADE.md` |
| Modified | `docs/PRIVACY_POLICY_DRAFT.md` |
| Modified | `docs/REWARDED_RELEASE.md` |
| New | `docs/SIMULATOR_RULES.md` |

## Configuration, tooling and overview (9)

| Change | Path |
|---|---|
| New | `app.config.js` |
| Modified | `app.json` |
| Modified | `eas.json` |
| Modified | `package.json` |
| New | `plugins/adConfig.cjs` |
| Modified | `pnpm-lock.yaml` |
| New | `react-native.config.js` |
| Modified | `README.md` |
| Modified | `scripts/check-beta.mjs` |
