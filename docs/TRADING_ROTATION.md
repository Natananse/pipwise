# Portrait, landscape and full-screen trading

The current source revision uses **Trade UI: Rotate 1** in Profile → Settings. It requires a new native APK: orientation is now `default` in app.json and the SDK-compatible `expo-screen-orientation` module has been added. Saving JavaScript or restarting Metro does not update an already-installed APK.

## Behavior

- Welcome, language and setup request portrait on native devices. On a phone, the welcome waits for a measured portrait window and the wizard keeps its draft during rotation. In an Android window with a shorter side of at least 600dp, the centered layout fits in landscape as well. This lets launch and onboarding proceed when the operating system retains a wide window.
- After setup, **Settings → Screen rotation → Auto / Portrait only** controls orientation. Auto follows the platform's default orientation policy; Android's system rotation setting still applies. Display preferences are saved separately from onboarding answers, with visible errors and retry controls.
- Portrait Trade keeps the market selector and quote above the chart, with the order editor below. Landscape puts the chart on the left and a separately scrollable market/quote/order panel on the right. The approximate 65/35 split gives the panel additional room on small phones or with larger type.
- Chart and order component identities stay stable during rotation and full-screen changes. Selected asset, timeframe, chart type, moving average, viewport and order fields/review remain. Resize ends stale finger gestures/momentum while retaining and repositioning active inspection.
- Trade reserves space for the floating tab bar or wide side menu. The menu remains visible through chart interactions, scrolling, tab changes and idle time. The keyboard and full-screen chart temporarily release the dock space. Leaving full-screen restores the menu immediately.
- Expand/collapse uses the same chart instance. Android Back exits full-screen without submitting or clearing the order. Entering full-screen dismisses the keyboard while preserving typed values.
- Android keeps its status bar visible and hides the system navigation buttons. An edge swipe reveals those buttons temporarily. [Expo NavigationBar for SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/navigation-bar/) applies [Android's transient swipe behavior](https://developer.android.com/develop/ui/views/layout/immersive). Gesture navigation and manufacturer policies can affect the visible indicator. The root owns navigation visibility. Routes and dialogs only set button contrast. A new Android build is required to apply the launch setting before JavaScript starts. On iOS the existing **Immersive mode** preference only controls the Trade status bar.
- The Risk ring estimates the loss if a practice position is manually closed at the stop target, including both simulator fees and USD/JPY conversion. Green is up to 1% of available virtual balance, amber up to 2%, red above 2%. Missing/invalid size or stop shows an unavailable estimate. Targets remain manual; there is no automatic exit or guaranteed loss limit.
- Shared sheets, provider/research charts, lessons, Review, Profile, Progress and support screens have short-window sizing, scrolling, safe-area or wrapping adjustments. Profile's statistics carousel realigns its selected page after resize.

## Check and build

```bash
pnpm lint
pnpm typecheck
node --test tests/*.test.cjs
pnpm dlx expo-doctor
pnpm beta:android
```

Open the completed EAS build link on the phone, download and install its APK, and compare the native version/build in Settings with the EAS artifact. The installed APK runs without Metro, a cable or the computer. Preview uses EAS remote versions and auto-increment; verify the actual Android `versionCode` is higher than every code already uploaded to Play before any Play upload. Do not use app.json's local number as evidence of the remotely assigned code.

The ignored generated android/ directory is not hand-edited. EAS regenerates native configuration for the new binary. A small local CNG plugin gives Android's activity an initial portrait orientation before JavaScript starts. The runtime owner then applies DEFAULT after setup for Auto, which explicitly releases that initial lock. Config introspection confirms the launch orientation, retained orientation/screen-size handling and adjustResize keyboard mode. iOS supports both landscape directions and starts portrait; requireFullScreen enables portrait locking on older iPads. Native splash behavior, system rotation and keyboard timing must still be tested with the rebuilt binary.

## Phone acceptance

- [ ] Confirm **Trade UI: Rotate 1**, the expected native version/build, phone model, Android version and test date.
- [ ] Rotate portrait → landscape → portrait with quantity, stop and take-profit typed; repeat during Review. Confirm values, side and selected asset survive, and that rotation never places an order.
- [ ] Select another timeframe, zoom and pan away from the latest candle, inspect a candle, then rotate repeatedly. Confirm timeframe, view and inspected candle remain; verify the next pan/pinch/hold works normally.
- [ ] Enter and exit full-screen in both orientations; repeat while an order is in progress. Check chart tools, Android Back, and that the draft is unchanged afterward.
- [ ] On a small landscape phone, scroll only the right panel through every input, Risk ring and confirmation. The left chart must remain stationary and usable. Verify blank, invalid and valid risk estimates for Buy, Sell and USD/JPY.
- [ ] Focus each order field, show/hide the keyboard and rotate while it is open. The focused field and review/confirm action must remain reachable. Repeat in sheets, profile editing, auth, feedback and account-deletion reauthentication.
- [ ] Test both landscape directions with the cutout on each side; check all four safe-area edges. Repeat using gesture navigation and three-button navigation.
- [ ] On an installed Android build, check both navigation modes in portrait and landscape. Confirm the clock, signal and battery stay visible. Swipe up from the system edge, let the buttons disappear, and verify that ordinary taps and scrolling leave them hidden. Repeat after keyboard dismissal, a sheet, Photos or Files, rotation and app resume.
- [ ] Check all five PipWise tabs after scrolling, tapping a chart, changing tabs and waiting. Repeat with legacy display preferences. Enter and exit full-screen and check that the dock or side menu returns immediately, clear of Buy, Sell and the last scrollable item. Test English and Amharic on small and wide screens.
- [ ] Choose Portrait only, relaunch and verify the lock; choose Auto and verify rotation, including with Android's system auto-rotate disabled/enabled.
- [ ] Cold-launch while physically holding the phone sideways. Verify the original full-screen welcome and native splash handoff, all ten languages including Arabic RTL, and all three questions remain portrait. Check Back, failed-save retry, kill/reopen mid-setup, saved-step resume, Replay onboarding and Settings → Onboarding questions. Check a returning-user launch too.
- [ ] Increase font/display size. Check narrow and large screens, lessons/quizzes, Review answer controls, Progress, both Profile statistics pages, Settings, Portfolio, Markets, legal pages and support forms. Reopen existing wallet/preferences/lesson progress and verify retained data.

## Verification limits and recovery

Automated tests and Android/iOS bundle exports do not establish actual phone painting, keyboard visibility, gesture performance or native splash timing. Record phone results separately; no measured 60fps claim is made.

The Android initial-portrait plugin covers launch before JavaScript, while the measured portrait presentation guard also protects Replay/setup transitions and bounds waiting instead of clearing data. Expo documents that newer resizable iOS windows may still refuse orientation locks; the current release target remains Android. Verify any future iOS release separately: https://docs.expo.dev/versions/v58.0.0/sdk/screen-orientation/.

If display preferences fail to load/save, use the Settings retry control. If native orientation cannot be applied, use its retry control or turn the phone upright. Preserve local data while reporting problems; uninstalling can erase practice data. Reverting the source and rebuilding the prior configuration is the release rollback; no database or server changes are part of this stage.
