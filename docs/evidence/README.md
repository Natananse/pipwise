# PipWise local verification • 13 December 2026

All examples use disposable demo accounts. These are local development captures. No personal data, live prices or real trades were used.

## Android emulator

The debug app ran on a disposable Android 17 (API 37) x86_64 emulator with 16 KB pages. Airplane mode was on. Only the local development bundle used a reverse port connection. The two display settings were 720 × 1280 at 320 dpi and 1080 × 2400 at 420 dpi.

| Capture | What to check |
| --- | --- |
| [PW21 before answering](android-question.png) | On a 360 dp screen the fees, entry, exit and three choices are visible above the dock. |
| [After choosing +$0.20](android-answer.png) | The explanation gives the gross move, both fees and the exact result of −$0.23404. |
| [Restored with 130% text](android-large-text.png) | The same selection and expanded arithmetic survived a cold launch. The amounts remain visible with reduced motion enabled. |
| [Rotated into landscape](android-landscape.png) | The breakdown stays readable above the navigation bar. |
| [Replay after returning to the app](android-replay.png) | Android Downloads loaded the CSV. The chart labels it user-supplied and unverified. One step and a trip through Home and Recents left 41 completed bars. |
| [Native portrait card](PipWise-PW21-portrait.png) and [native square card](PipWise-PW21-square.png) | Actual PNGs exported by the app at 1080 × 1920 and 1080 × 1080. Both display PW21 without revealing the answer. The Android share sheet was dismissed without sending. |

## Chrome at 412 × 880

| Capture | What to check |
| --- | --- |
| [Guided trade](web-tutorial.png) | The tutorial bought 0.5 XAU/USD at 2346.75 and closed at 2347.35. The $0.30 gain became a $0.17 loss after costs. |
| [Lesson 1 in Amharic](web-lesson-am.png) | The learner can switch languages and answer in Amharic. A fluent reviewer still needs to check the translation. |
| [Replay decision and wallet](web-replay.png) | The [synthetic CSV](../fixtures/replay-synthetic-eurusd-1m.csv) gave $0.21700 and $0.21704 in charges. The replay wallet ended at $9,999.77. |
| [Standard trade journal](web-journal.png) | A closed simulated gold order has a saved reflection, exact arithmetic and a suggested activity. |
| [Virtual challenge](web-challenge.png) | One 1,000-unit EUR/USD buy and manual close left $10,000.10 in the separate run. Both loss limits reflect the close. |
| [Presentation](web-presentation.png) | PW51 asks the follow-up without disclosing the answer until reveal. |

Only local traffic was allowed during the Chrome checks. An intentionally blocked session request triggered the offline demo path. Browser and emulator checks do not establish production service availability.

See the [implementation checklist, remaining checks and demo](../PIPWISE_UPGRADE.md) and [changed files](CHANGED_FILES.md).
