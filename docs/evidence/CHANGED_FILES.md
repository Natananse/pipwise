# PipWise changed files

The local changes relative to `01cfb32` include 83 modified and 81 new files, including this inventory. This list excludes ignored build outputs and temporary test files.

See the [implementation checklist](../PIPWISE_UPGRADE.md) for the work by feature and the [evidence index](README.md) for test captures.

## Project root

| File | Change |
| --- | --- |
| [README.md](../../README.md) | Modified |
| [package.json](../../package.json) | Modified |
| [pnpm-lock.yaml](../../pnpm-lock.yaml) | Modified |

## `docs/`

| File | Change |
| --- | --- |
| [BETA_TESTING.md](../../docs/BETA_TESTING.md) | Modified |
| [GOOGLE_PLAY_RELEASE_CONTENT.md](../../docs/GOOGLE_PLAY_RELEASE_CONTENT.md) | Modified |
| [MARKET_DATA.md](../../docs/MARKET_DATA.md) | Modified |
| [PIPWISE_MARKETING.md](../../docs/PIPWISE_MARKETING.md) | New |
| [PIPWISE_UPGRADE.md](../../docs/PIPWISE_UPGRADE.md) | New |
| [PRIVACY_POLICY_DRAFT.md](../../docs/PRIVACY_POLICY_DRAFT.md) | Modified |
| [REPLAY.md](../../docs/REPLAY.md) | New |
| [VIRTUAL_CHALLENGE.md](../../docs/VIRTUAL_CHALLENGE.md) | New |

## `docs/evidence/`

| File | Change |
| --- | --- |
| [CHANGED_FILES.md](../../docs/evidence/CHANGED_FILES.md) | New |
| [PipWise-PW21-portrait.png](../../docs/evidence/PipWise-PW21-portrait.png) | New |
| [PipWise-PW21-square.png](../../docs/evidence/PipWise-PW21-square.png) | New |
| [README.md](../../docs/evidence/README.md) | New |
| [android-answer.png](../../docs/evidence/android-answer.png) | New |
| [android-landscape.png](../../docs/evidence/android-landscape.png) | New |
| [android-large-text.png](../../docs/evidence/android-large-text.png) | New |
| [android-question.png](../../docs/evidence/android-question.png) | New |
| [android-replay.png](../../docs/evidence/android-replay.png) | New |
| [web-challenge.png](../../docs/evidence/web-challenge.png) | New |
| [web-journal.png](../../docs/evidence/web-journal.png) | New |
| [web-lesson-am.png](../../docs/evidence/web-lesson-am.png) | New |
| [web-presentation.png](../../docs/evidence/web-presentation.png) | New |
| [web-replay.png](../../docs/evidence/web-replay.png) | New |
| [web-tutorial.png](../../docs/evidence/web-tutorial.png) | New |

## `docs/fixtures/`

| File | Change |
| --- | --- |
| [replay-synthetic-eurusd-1m.csv](../../docs/fixtures/replay-synthetic-eurusd-1m.csv) | New |

## `src/app/`

| File | Change |
| --- | --- |
| [_layout.tsx](../../src/app/_layout.tsx) | Modified |
| [auth.tsx](../../src/app/auth.tsx) | Modified |
| [chart-coach.tsx](../../src/app/chart-coach.tsx) | Modified |
| [delete-account.tsx](../../src/app/delete-account.tsx) | Modified |
| [feedback.tsx](../../src/app/feedback.tsx) | Modified |
| [mini-lesson.tsx](../../src/app/mini-lesson.tsx) | New |
| [paywall.tsx](../../src/app/paywall.tsx) | Modified |
| [portfolio.tsx](../../src/app/portfolio.tsx) | Modified |
| [presentation.tsx](../../src/app/presentation.tsx) | New |
| [puzzle.tsx](../../src/app/puzzle.tsx) | New |
| [replay.tsx](../../src/app/replay.tsx) | New |
| [settings.tsx](../../src/app/settings.tsx) | Modified |
| [virtual-challenge.tsx](../../src/app/virtual-challenge.tsx) | New |
| [walkthrough.tsx](../../src/app/walkthrough.tsx) | New |

## `src/app/(tabs)/`

| File | Change |
| --- | --- |
| [analyse.tsx](../../src/app/%28tabs%29/analyse.tsx) | Modified |
| [learn.tsx](../../src/app/%28tabs%29/learn.tsx) | Modified |
| [practice.tsx](../../src/app/%28tabs%29/practice.tsx) | Modified |
| [profile.tsx](../../src/app/%28tabs%29/profile.tsx) | Modified |
| [top.tsx](../../src/app/%28tabs%29/top.tsx) | Modified |

## `src/components/`

| File | Change |
| --- | --- |
| [CashExplainer.tsx](../../src/components/CashExplainer.tsx) | New |
| [EquityCurve.tsx](../../src/components/EquityCurve.tsx) | Modified |
| [LessonActivity.tsx](../../src/components/LessonActivity.tsx) | New |
| [LessonChart.tsx](../../src/components/LessonChart.tsx) | New |
| [LessonGlossary.tsx](../../src/components/LessonGlossary.tsx) | New |
| [LessonReading.tsx](../../src/components/LessonReading.tsx) | New |
| [LessonTip.tsx](../../src/components/LessonTip.tsx) | New |
| [MarketDesk.tsx](../../src/components/MarketDesk.tsx) | Modified |
| [OrderBottomSheet.tsx](../../src/components/OrderBottomSheet.tsx) | Modified |
| [PracticeChooser.tsx](../../src/components/PracticeChooser.tsx) | New |
| [PracticeProgress.tsx](../../src/components/PracticeProgress.tsx) | New |
| [PracticeScreen.tsx](../../src/components/PracticeScreen.tsx) | New |
| [PredictionChart.tsx](../../src/components/PredictionChart.tsx) | Modified |
| [ProIllustration.tsx](../../src/components/ProIllustration.tsx) | Modified |
| [PublicCard.tsx](../../src/components/PublicCard.tsx) | New |
| [PuzzlePlayer.tsx](../../src/components/PuzzlePlayer.tsx) | New |
| [PuzzleShare.tsx](../../src/components/PuzzleShare.tsx) | New |
| [RiskRing.tsx](../../src/components/RiskRing.tsx) | Modified |
| [Sparkline.tsx](../../src/components/Sparkline.tsx) | Modified |
| [TradeCoach.tsx](../../src/components/TradeCoach.tsx) | New |
| [TradeJournal.tsx](../../src/components/TradeJournal.tsx) | New |
| [TradingChart.tsx](../../src/components/TradingChart.tsx) | Modified |
| [design.tsx](../../src/components/design.tsx) | Modified |
| [reference.tsx](../../src/components/reference.tsx) | Modified |
| [useChartController.ts](../../src/components/useChartController.ts) | Modified |
| [useChartGestures.ts](../../src/components/useChartGestures.ts) | Modified |

## `src/lib/`

| File | Change |
| --- | --- |
| [accountDeletion.ts](../../src/lib/accountDeletion.ts) | Modified |
| [cardExport.ts](../../src/lib/cardExport.ts) | New |
| [cardLayout.ts](../../src/lib/cardLayout.ts) | New |
| [challengeStore.ts](../../src/lib/challengeStore.ts) | New |
| [chartCoachClient.ts](../../src/lib/chartCoachClient.ts) | Modified |
| [chartPractice.ts](../../src/lib/chartPractice.ts) | Modified |
| [chartReview.ts](../../src/lib/chartReview.ts) | Modified |
| [chartUploads.ts](../../src/lib/chartUploads.ts) | Modified |
| [chartViewport.ts](../../src/lib/chartViewport.ts) | Modified |
| [dailyPuzzles.ts](../../src/lib/dailyPuzzles.ts) | New |
| [demoMarket.ts](../../src/lib/demoMarket.ts) | Modified |
| [demoMarketProvider.tsx](../../src/lib/demoMarketProvider.tsx) | Modified |
| [feedback.ts](../../src/lib/feedback.ts) | Modified |
| [glossary.ts](../../src/lib/glossary.ts) | New |
| [learnerRecord.ts](../../src/lib/learnerRecord.ts) | New |
| [learnerRecords.tsx](../../src/lib/learnerRecords.tsx) | New |
| [learnerStorage.ts](../../src/lib/learnerStorage.ts) | New |
| [learningEvents.ts](../../src/lib/learningEvents.ts) | New |
| [legal.ts](../../src/lib/legal.ts) | Modified |
| [lessonAttempts.ts](../../src/lib/lessonAttempts.ts) | New |
| [lessonExercises.ts](../../src/lib/lessonExercises.ts) | New |
| [lessonProgress.tsx](../../src/lib/lessonProgress.tsx) | New |
| [lessons.ts](../../src/lib/lessons.ts) | Modified |
| [market.ts](../../src/lib/market.ts) | Modified |
| [marketAnalysis.ts](../../src/lib/marketAnalysis.ts) | Modified |
| [marketClient.ts](../../src/lib/marketClient.ts) | Modified |
| [marketTypes.ts](../../src/lib/marketTypes.ts) | Modified |
| [neonAuth.ts](../../src/lib/neonAuth.ts) | Modified |
| [orderRisk.ts](../../src/lib/orderRisk.ts) | Modified |
| [pendingPuzzle.ts](../../src/lib/pendingPuzzle.ts) | New |
| [persistence.ts](../../src/lib/persistence.ts) | Modified |
| [practiceLog.ts](../../src/lib/practiceLog.ts) | New |
| [practiceNumber.ts](../../src/lib/practiceNumber.ts) | New |
| [presentation.ts](../../src/lib/presentation.ts) | New |
| [puzzles.ts](../../src/lib/puzzles.ts) | New |
| [readingsFoundations.ts](../../src/lib/readingsFoundations.ts) | New |
| [readingsPractice.ts](../../src/lib/readingsPractice.ts) | New |
| [replay.ts](../../src/lib/replay.ts) | New |
| [replaySession.ts](../../src/lib/replaySession.ts) | New |
| [session.tsx](../../src/lib/session.tsx) | Modified |
| [simulator.ts](../../src/lib/simulator.ts) | Modified |
| [theme.tsx](../../src/lib/theme.tsx) | Modified |
| [tradeCoach.ts](../../src/lib/tradeCoach.ts) | New |
| [tradeJournal.ts](../../src/lib/tradeJournal.ts) | New |
| [virtualChallenge.ts](../../src/lib/virtualChallenge.ts) | New |
| [virtualChallengeProvider.tsx](../../src/lib/virtualChallengeProvider.tsx) | New |
| [walkthrough.ts](../../src/lib/walkthrough.ts) | New |
| [walletPersistence.ts](../../src/lib/walletPersistence.ts) | Modified |
| [workspace.tsx](../../src/lib/workspace.tsx) | Modified |

## `src/server/`

| File | Change |
| --- | --- |
| [chartCoachApi.ts](../../src/server/chartCoachApi.ts) | Modified |
| [marketApi.ts](../../src/server/marketApi.ts) | Modified |

## `tests/`

| File | Change |
| --- | --- |
| [account-deletion-client.test.cjs](../../tests/account-deletion-client.test.cjs) | Modified |
| [auth-screen.test.cjs](../../tests/auth-screen.test.cjs) | Modified |
| [bright-trade.test.cjs](../../tests/bright-trade.test.cjs) | Modified |
| [cards.test.cjs](../../tests/cards.test.cjs) | New |
| [chart-coach-api.test.cjs](../../tests/chart-coach-api.test.cjs) | Modified |
| [chart-coach-client.test.cjs](../../tests/chart-coach-client.test.cjs) | Modified |
| [chart-coach-handoff.test.cjs](../../tests/chart-coach-handoff.test.cjs) | Modified |
| [chart-uploads.test.cjs](../../tests/chart-uploads.test.cjs) | Modified |
| [chart-viewport.test.cjs](../../tests/chart-viewport.test.cjs) | Modified |
| [chartPractice.test.cjs](../../tests/chartPractice.test.cjs) | Modified |
| [demo-market-provider.test.cjs](../../tests/demo-market-provider.test.cjs) | Modified |
| [demo-market.test.cjs](../../tests/demo-market.test.cjs) | Modified |
| [education-ui.test.cjs](../../tests/education-ui.test.cjs) | Modified |
| [feedback.test.cjs](../../tests/feedback.test.cjs) | Modified |
| [learner-storage.test.cjs](../../tests/learner-storage.test.cjs) | New |
| [lesson-exercises.test.cjs](../../tests/lesson-exercises.test.cjs) | New |
| [market-api.test.cjs](../../tests/market-api.test.cjs) | Modified |
| [market-client.test.cjs](../../tests/market-client.test.cjs) | Modified |
| [market-mode.test.cjs](../../tests/market-mode.test.cjs) | Modified |
| [market-session.test.cjs](../../tests/market-session.test.cjs) | New |
| [neon-auth.test.cjs](../../tests/neon-auth.test.cjs) | Modified |
| [onboarding-persistence.test.cjs](../../tests/onboarding-persistence.test.cjs) | Modified |
| [order-rotation.test.cjs](../../tests/order-rotation.test.cjs) | Modified |
| [paywall-billing.test.cjs](../../tests/paywall-billing.test.cjs) | Modified |
| [portfolio.test.cjs](../../tests/portfolio.test.cjs) | Modified |
| [practice-screens.test.cjs](../../tests/practice-screens.test.cjs) | New |
| [profile-identity.test.cjs](../../tests/profile-identity.test.cjs) | Modified |
| [puzzle-player.test.cjs](../../tests/puzzle-player.test.cjs) | New |
| [puzzles.test.cjs](../../tests/puzzles.test.cjs) | New |
| [readings.test.cjs](../../tests/readings.test.cjs) | New |
| [replay.test.cjs](../../tests/replay.test.cjs) | New |
| [risk-ring.test.cjs](../../tests/risk-ring.test.cjs) | New |
| [root-fonts.test.cjs](../../tests/root-fonts.test.cjs) | Modified |
| [screen-clearance.test.cjs](../../tests/screen-clearance.test.cjs) | Modified |
| [session-startup.test.cjs](../../tests/session-startup.test.cjs) | Modified |
| [simulator.test.cjs](../../tests/simulator.test.cjs) | Modified |
| [trade-coach-screen.test.cjs](../../tests/trade-coach-screen.test.cjs) | New |
| [trade-journal.test.cjs](../../tests/trade-journal.test.cjs) | New |
| [virtual-challenge.test.cjs](../../tests/virtual-challenge.test.cjs) | New |
| [walkthrough.test.cjs](../../tests/walkthrough.test.cjs) | New |

## `tests/support/`

| File | Change |
| --- | --- |
| [local.cjs](../../tests/support/local.cjs) | New |
