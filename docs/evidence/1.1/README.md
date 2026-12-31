# PipWise 1.1 Android walkthrough

These are screenshots from a disposable Android 17 emulator at 2× density. The left column uses the review source at `1a8d058`. The right column shows local 1.1 changes during testing. Both runs used the same pre-existing debug shell and simulated wallet. The status bar, quotes and lesson state change with time. These captures document development checks and should stay out of the store listing.

## Main screens at 390 × 844 dp

| Screen | Review | Candidate |
|---|---|---|
| Welcome and language | <img src="before-onboarding.png" alt="Review Welcome and language" width="250"> | <img src="after-welcome.png" alt="Updated Welcome and language" width="250"> |
| Sign in or continue as a guest | <img src="before-auth.png" alt="Review Sign in or continue as a guest" width="250"> | <img src="after-auth.png" alt="Updated Sign in or continue as a guest" width="250"> |
| Trade | <img src="before-trade.png" alt="Review Trade" width="250"> | <img src="after-trade.png" alt="Updated Trade" width="250"> |
| Learning path | <img src="before-learn.png" alt="Review Learning path" width="250"> | <img src="final-learn.png" alt="Updated Learning path" width="250"> |
| Progress | <img src="before-progress.png" alt="Review Progress" width="250"> | <img src="final-progress.png" alt="Updated Progress" width="250"> |
| Profile | <img src="before-profile.png" alt="Review Profile" width="250"> | <img src="final-profile.png" alt="Updated Profile" width="250"> |

The right-hand Learn, Progress and Profile images follow completion of the first lesson, including a cold launch. Each displays the same saved completion. The unchanged $10,000 balance comes from demo mode.

## Chart interaction

On a 1-minute series, reset showed 18:30–18:57 UTC. Bringing two contacts together widened the interval to 17:45–18:57. Spreading them narrowed it to 18:08–18:34. Dragging to older prices moved it to 17:53–18:19. Fullscreen, rotation and Android Back preserved that window.

| Reset | Pinch out to more history | Spread to fewer candles | Pan to earlier prices |
|---|---|---|---|
| <img src="after-reset.png" width="174" alt="Reset"> | <img src="after-pinch-out.png" width="174" alt="More history"> | <img src="after-pinch-in.png" width="174" alt="Zoomed in"> | <img src="after-pan.png" width="174" alt="Panned"> |

[All available history](zoom-limit.png) · [Portrait fullscreen](after-full-portrait.png) · [Return to Trade](after-landscape-back.png)

<img src="after-landscape.png" width="720" alt="Landscape fullscreen with the same time range">

## Text and screen sizes

| 320 × 640 dp | 360 × 800 dp | 412 × 915 dp | 412 × 915 dp at 130% type |
|---|---|---|---|
| <img src="trade-320-btc.png" width="172" alt="Compact Trade"> | <img src="retest-search.png" width="172" alt="Filtered gold result above Gboard"> | <img src="trade-412-btc.png" width="172" alt="Large phone Trade"> | <img src="large-412.png" width="172" alt="Trade with enlarged text"> |

On the smallest display, scroll for the rest of the controls. The market picker keeps the input and the matching gold result above the keyboard. Some Android configurations recreate the activity when the system text size changes.

| Arabic setup | Amharic course | Amharic lesson | Settings |
|---|---|---|---|
| <img src="arabic.png" width="172" alt="Right to left setup"> | <img src="after-learn-am.png" width="172" alt="Amharic learning path"> | <img src="after-learn-am-lesson.png" width="172" alt="Amharic exercise"> | <img src="final-settings.png" width="172" alt="Display and reminder settings"> |

See the [release report](../../PIPWISE_1_1_RELEASE.md) for build limits and the remaining checks.

## One virtual order across a restart

[Review](review-order.png) → [simulated fill](order-placed.png) → [open position after restart](open-position.png) → [first close preview](close-confirm.png) → [actual close in the journal](closed.png)

The first close was cancelled, so the indicator in the preview is an estimate. The journal records the actual exit at 2342.32, a $0.21 gross gain, $0.50 per side and a $0.79 net loss. [Trade after the close at 360dp](btc-finalb.png) shows $9,999.21 and the single-line Bitcoin quote.

## Settings and tablet retests

[Profile with opt-in reminder](reminder2.png) · [Replay starting at 1 of 4](replay-confirm.png) · [Questions starting at 2 of 4](review-questions.png)

During 1200 × 800 dp testing, the app [waited for portrait at launch](tablet-startup.png) and [showed a dark margin behind the rail](tablet-settled.png). The corrected build of the JavaScript opened directly to the saved workspace on a cold launch with the emulator still locked in landscape.

<img src="tablet-afterwide.png" width="740" alt="Trade and order form after a landscape tablet cold launch">

## Latest quote during active ticks

An [earlier capture](quote-delay.png) showed 2342.84 on the chart while the header and order form already read 2342.81. On the patched screen the same three locations agreed in each successive capture at [2340.54](consistent-4.png), [2340.59](consistent-5.png) and [2340.66](consistent-6.png). These are simulator values. A later confirmation can execute at a different simulated price.
