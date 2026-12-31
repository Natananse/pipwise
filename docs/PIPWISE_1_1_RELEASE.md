# PipWise 1.1.0 · Android release report

27 December 2026 · `io.pipwise.app` · `feature/pipwise-1.1-final`

**Decision — keep this candidate out of production until the signed-device and service checks below pass.** The local branch starts from the verified remote tip of `review/pipwise-1.1-ux` at `1a8d0589ae495b0a502a5157992accfe60edb360`. Existing edits were backed up and retained. No push, merge, remote configuration change, deployment, cloud build, store upload or submission took place.

The owner identified 1.0.0 (14) as published and 1.1.0 (17) as unpublished. A read-only EAS production version query returned **17**. Both Android profiles auto-increment the remote version. Expect at least **18** for the next build. A preview can take 18, so verify the actual number of the subsequent production build and compare it with every Play track. No version was reserved.

[Bug register by severity, path, reproduction, fix and test](PIPWISE_1_1_AUDIT.md) · [Complete file inventory](evidence/1.1/CHANGES.md) · [Before and after screenshots](evidence/1.1/README.md) · [Native Google investigation](NATIVE_GOOGLE.md)

## What changed

- **Start and sign in.** A short splash honors reduced motion. A single welcome and language step precedes experience, markets and goal. First-time choices persist while the user works. The educational notice remains required. Settings can reopen setup without clearing the active demo or resetting completion. Email, signup, code confirmation and password recovery stay in-app. Grouped codes, paste, password controls, action-specific loading, local validation, retry, cancellation and Android Back are covered. The $10,000 guest path stays prominent.
- **Google.** Other sign-in options explains the secure browser handoff. Android requests a Custom Tab in the existing task, with a checked callback and bounded provider requests. Browser behavior depends on the installed browser. No OAuth WebView or account migration was added. A native picker still needs certificate-bound clients, a validated server exchange and proof that the same Neon identity and session resume.
- **Home and charts.** Five labeled destinations, a visible dock unless the learner chose immersive mode, compact equity and one first action. An explicit learning or analysis goal takes precedence. Beginners can open guided practice, intermediate practice routes to chart exercises, and advanced users can go to replay. The guide has a separate tutorial wallet. The chart has inline controls, anchored two-finger zoom, pan, vertical Move, long-press inspection, double-tap zoom, Latest, reset, fullscreen, timeframe, line/candles, average and reference levels. It preserves historical context and reports when all available bars are visible.
- **Markets and orders.** Match supported pairs with or without separators, common names and Amharic aliases. The selected instrument stays attached to the order when filters change. Reopening clears search. The keyboard stays with the picker. Buy and Sell share the selected quote. The form distinguishes quantity, available funds, collateral, entry fee, estimated closing fee and optional targets. Prices can move while reviewing. Targets still require a manual close. Review guards reject duplicate and outdated confirm or close actions.
- **Learn.** All 83 existing lessons remain available under the same identities. Eight ten-lesson seasons lead to lessons 81–83. The learning path shows the current lesson, estimated time, saved work, mistakes, progress and availability. The chapter browser remains available. Existing access is preserved. English and Amharic lesson paths share progress. See the ad rules below.
- **Progress.** Daily practice resumes the correct exercise. Seven UTC days, streaks, unique completions, finished seasons, real open and closed trade counts, a journal and six milestones avoid invented wins or achievements. A completed replay is counted after the final frame. Earlier replay activity without reliable completion evidence receives no retroactive badge.
- **Profile and display.** Compact account identity and avatar, course status, clearer Settings groups, reminders, privacy, help, feedback, legal material and guarded account actions. Reminders are off by default, appear only in Profile after opt-in and never schedule an OS notification. Manrope and Ethiopic fonts, all ten setup languages, contrast, larger touch areas, labels and reduced-motion support are retained or improved.
- **Data and performance.** Existing learner scopes, storage keys, authentication, wallet calculations and database infrastructure remain. New reminder and replay fields are optional and validated. Missing marks for open positions or invalid saves surface a recoverable error. Loading, cancellation and retry paths protect unread data. Secure writes are deduplicated and guest startup defers provider work. Hidden views and idle Profile stop consuming price ticks. No new direct dependencies, manual native changes or database migrations were needed. Eight existing packages received SDK 58 compatibility patches.

## Local verification

Checked on Linux with Node 24.18.0, pnpm 11.20.0, Expo 58.1.5 and React Native 0.88.2. The final app and scripts are at `a14447a`. Later commits contain evidence and documentation. The audit records 67 fixes and configuration findings, including the two pre-fix release blockers and intermediate issues. One intermittent runtime observation remains open.

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed again after SDK patches. pnpm-lock.yaml remains the sole JavaScript package lock. |
| `pnpm lint` and `pnpm typecheck` | Both passed. |
| `pnpm test` | **906 passed, zero failed, zero skipped** in 45.17 seconds. The reported review baseline was 827. |
| `pnpm dlx expo-doctor` | **20/20**. The initial run flagged eight patches and a transient React Native Directory failure. After `pnpm exec expo install --fix --pnpm`, the ordinary checks passed twice. No check was excluded. |
| `pnpm exec expo install --check` | Dependencies up to date. pnpm warned about peer dependencies during install. No unrelated upgrade was attempted. |
| `pnpm exec expo export --platform android` | Passed with two workers and a separate temporary output folder. The Hermes entry was 7,813,916 bytes. The export contains JavaScript and assets. A signed APK or AAB still needs a native build. |
| `pnpm beta:check --profile preview --platform android` | Passed. Local config selects internal APK, returning-user behavior and test ads. |
| `pnpm beta:check --profile production --platform android` | Passed. Local config selects store AAB, remote auto-increment and the authorized production ad path. |
| Emulator | 44 PNGs in the [gallery](evidence/1.1/README.md). The tests used a disposable AVD. No real credentials, private learner records or production ad interactions were used. |

The export printed the Google Mobile Ads missing iOS app ID warning. This candidate targets Android and excludes that library from iOS autolinking. Do not use this run to certify iOS. CLI color-output warnings had no effect on the artifact.

## Measurements

Run `node scripts/benchmark-practice.cjs` from the repository root with the review revision available locally. These are one host's median JavaScript timings against that exact revision. The script uses the same compiler, alternates execution order and checks outputs. It drops three warm-up rounds, then measures 101 encodes, 31 validations and nine batches per chart mode. Chart batches use 120 deterministic candles, 28 visible, 2,000 viewport changes and no moving average.

| Work measured | Review | Candidate | Reduction |
|---|---:|---:|---:|
| Encode a saved simulated market | 7.547 ms | 2.591 ms | 65.7% |
| Parse and validate a saved market | 9.021 ms | 3.255 ms | 63.9% |
| Build 2,000 candle geometries | 53.516 ms | 49.835 ms | 6.9% |
| Build 2,000 line geometries | 55.937 ms | 19.577 ms | 65.0% |
| Initial full-library lesson rows in the UI harness | 83 | 20 | 63 fewer, remaining rows still searchable |
| Scheduled splash animation with resources ready | 1,700 ms | ≤450 ms | 1,250 ms less scheduled time, zero for reduced motion |

The price subscription fixture emitted zero idle Profile updates during ten challenge ticks and ten updates when an open moving position needed quotes. The Trade harness committed one route render per tick across 120 ticks. A single foreground day-boundary timer replaces 30-second polling. During an intermediate debug run, nine process samples on the emulator ranged from about 490 to 548 MiB PSS. That is a diagnostic sample of the whole debug process. There is no comparable release-device memory baseline. The numbers above do not measure physical-device FPS, battery life, network latency or launch-to-interactive time.

## Android journeys

The device was an isolated x86_64 Android 17 emulator (API 37, 16 KB pages). It used the existing local debug shell, native version 1.0.0 code 1, with local Metro JavaScript. The old shell lacks the ad module. It is useful for checking safe failure and screen behavior. It cannot validate the signed 1.1 binary, native ad delivery, certificate-bound OAuth or a Play update. No physical phone was tested. Test names below refer to files in `tests/` with the suffix `.test.cjs`.

| Requested journey | Evidence and remaining work |
|---|---|
| 1. Fresh install | Installed the debug shell on a clean emulator. Ran the review screens and first demo. Exercised candidate welcome, language and questions via replay and fixtures. Repeat the entire clean install on the signed preview. |
| 2. Upgrade | Switched the same install from review to candidate JS. Retained the demo and its balance. Legacy and corrupt records, learner switching, missing marks and retry are covered by learner-storage, wallet-persistence and session-startup. Still need the signed 14 → newer Play upgrade. |
| 3. Demo | Entered the $10,000 practice account, persisted a lesson and market choice, and tested Settings replay, opt-in reminder and a trade. |
| 4–5. Registration and verification | Auth-screen, account-details-client, auth-email and callback tests exercise validation, code paste, resend, failures and handoff. Live registration and email delivery remain open. |
| 6. Login and logout | Inspected sign-in and returned to the demo. Mocked secure session, sign-out, account switch, deletion and cancellation tests passed. No real account was changed or deleted. |
| 7. Recovery | Password-recovery-screen and auth callbacks cover the in-app reset, errors and expired codes. Live inbox and reset remain open. |
| 8. Google and cancellation | Opened Other sign-in options and inspected the browser notice. Native-oauth and auth-callback tests cover cancellation, Android Back, restarts and failed exchanges. The real provider round trip still needs configured credentials and signing. |
| 9. Guided trade | Walkthrough and simulator tests cover sizing, fees and tutorial isolation. Repeat end to end on a signed phone. |
| 10. Market selection | Filtered BTCUSD and XAUUSD on the emulator, chose gold and verified the selection on cold launch. Bright-trade covers the requested aliases, selected state, favorite changes and draft preservation. |
| 11–12. Chart, landscape and fullscreen | Injected two independent touch contacts into the emulator, narrowed and widened the range, panned, reset, reached the 120-bar limit, rotated and used Back. Chart gesture, viewport, controller, renderer, presentation and rotation tests also cover interrupted contact, inspection, double-tap, Move, Latest and rolling data. See the [measured time windows](evidence/1.1/README.md#chart-interaction). |
| 13. Place and close | Reviewed and confirmed 1.06712 virtual gold units at 2342.12. Sent the app to the background, delivered a memory trim, stopped the process and relaunched. One open position remained. Cancelled a close, reviewed again and closed at 2342.32. Gross +$0.21 less two $0.50 fees yielded −$0.79 and $9,999.21 equity. The journal agreed. |
| 14. Lessons 1–10 | Completed and bookmarked lesson 1 in the emulator. After restart all three screens reported 1/83 and Learn offered lesson 2. Lessons, lesson-exercises, lesson-seasons and education-ui cover the full inventory and first gate. Completing all ten manually on a signed build remains open. |
| 15–18. First video, restart, second video and unlock | SDK event doubles and serialized storage fixtures verify individual taps, earned-only credit, reloading one credit, no automatic second ad, duplicate protection, all eight boundaries, timeout and recovery. The legacy shell recovered with the SDK unavailable. No actual video, consent dialog or production impression was requested for testing. |
| 19. Offline | Automated client, startup, provider, storage and ad failures cover retry and unavailable states. A sustained offline signed-device run remains open. Metro depends on the host connection. |
| 20. Language | Switched English and Amharic in Learn, checked an Ethiopic lesson and inspected Hindi and Arabic RTL setup. Review Amharic with a fluent speaker. Detailed journal coaching, some errors and secondary tools still fall back to English. |
| 21. Android Back | Exercised lesson dismissal, prior setup steps, fullscreen and Settings review. The two Settings paths start at 1/4 or 2/4. Back discards the review. Save returns to Settings with the demo active. |
| 22. Background and low memory | Sent Android trim-memory and restarted with a virtual position open. Simulated interrupted requests and restoration in tests. This does not reproduce a real OS low-memory kill or long-term pressure on an affordable handset. |

**Layout evidence.** Checked 390 × 844, 360 × 800, 320 × 640 and 412 × 915 dp, 130% font scale, phone rotation and a tablet-sized 800 × 1200 window in both orientations. The shortest phone needs scrolling for lower controls. Increasing the OS font scale on the old shell caused an Activity recreation warning. Check draft retention when changing system fonts mid-order. Test TalkBack, larger font steps and both navigation modes on actual hardware.

**Residual stability risk.** During an early, memory-constrained debug run, Android logged two maximum-update-depth errors in Reanimated's settled-props synchronization after market search. The revised picker, single-render quote path and SDK patches were retested. No later run reproduced the error. The stack trace does not identify a unique cause. Treat recurrence as a stop condition. Stress the signed preview with 10+ minutes of ticks, keyboard changes, gold/Bitcoin switches, chart interaction, foreground transitions and rotation. The [latest-marker retest](evidence/1.1/README.md#latest-quote-during-active-ticks) now shows matching prices across three ticks. Recheck rapid updates under load. Confirm actual fills and history always use the execution quote.

## AdMob and consent

| Setting | Verified in source and local configuration |
|---|---|
| Android app ID | `ca-app-pub-3677004432811896~1103366397` in app.json |
| Rewarded unit | `ca-app-pub-3677004432811896/2224876374` in src/ads/seasonAd.android.ts |
| Development and preview | Test rewarded ID, preview explicitly sets `EXPO_PUBLIC_ADMOB_LIVE=0`. Local QA and export used 0. |
| Production | Production Android profile alone sets `EXPO_PUBLIC_ADMOB_LIVE=1`. Production preflight inspected configuration only. Check remote overrides before building. |
| Access | Lessons 1–10 free. Finishing a season makes the next one eligible. A tap requests a single rewarded video. Only an earned SDK event grants one credit. A separate tap is required at 1/2. At 2/2 the season opens. Declining leaves prior access and trading available. |
| Failure and privacy | Saved progress must hydrate first. Requests check consent, avoid overlapping forms or videos, request non-personalized inventory, bound loading and handle interruption. A failed storage write can be retried. A pending credit is vulnerable if the process dies before storage acknowledges it. No banner, interstitial or app-open format was added. |

The owner reports that serving is enabled. The AdMob console, remote environment and signed manifest were not inspected. The [public policy](https://pipwise--beta.expo.app/privacy-policy) matched the in-app headings and paragraphs during the read-only check. [app-ads.txt](https://pipwise--beta.expo.app/app-ads.txt) matched the repository copy, and the [deletion page](https://pipwise--beta.expo.app/delete-account) was reachable. The [Play listing](https://play.google.com/store/apps/details?id=io.pipwise.app) indicated ads. Confirm the publisher and support identity versus the policy operator and privacy contact. A reachable page does not prove that an email or deletion request works.

## Preparing a preview APK

The following cloud steps require owner authorization. Run from the reviewed commit in a clean checkout with Node 24.18.0 and pnpm 11.20.0. Keep private provider secrets and service credentials outside the mobile environment. Both EAS Android profiles select the public mobile `production` environment.

```sh
pnpm install --frozen-lockfile
pnpm beta:check --profile preview --platform android
pnpm dlx eas-cli@latest whoami
pnpm dlx eas-cli@latest build:version:get --platform android --profile preview
# Only after approval for a cloud build
pnpm dlx eas-cli@latest build --platform android --profile preview
```

Download the APK from that EAS build, record its build ID and checksum, verify the package, code, signer, 1.1.0 version and test-ad setting. Install on a dedicated test device and launch without Metro. Never uninstall or clear an existing learner's copy to bypass a signature conflict. An internally signed APK can have a different key from the Play install. Use an authorized Play test track for the genuine upgrade path with the same signing identity.

## Google Play approval checklist

- [ ] Approve the commit and preview build charge or quota. Inspect current EAS identity, public environment, signing access, remote version and Play track codes. Keep the existing package and signing lineage.
- [ ] On a physical low-cost phone and a larger device, validate clean startup, release splash, Back, IME, TalkBack, reduced motion, text sizes, both rotations, fullscreen, chart stress and offline recovery. Confirm all ten languages are selectable. Have a fluent reviewer check Amharic copy and screenshots.
- [ ] Use test accounts for email, delivery, code paste, reset, logout, deletion, Google cancellation and successful return. Switch users and demo. Confirm separate histories, credentials and preferences, and that cancellation is harmless. Verify deployed auth relay, trusted origins and provider credentials with the owner.
- [ ] Use only [test ads](https://developers.google.com/admob/android/test-ads). Test the first ten lessons, decline, early close, one credit, force-stop, reload, second explicit choice, unlock, no fill, slow network, offline and privacy re-entry. Check [consent](https://developers.google.com/admob/android/privacy), the rewarded unit, video-only creative settings and ad pods in AdMob. Follow the [rewarded checklist](REWARDED_RELEASE.md). Never click live ads or generate production impressions for testing.
- [ ] When preview passes and the owner authorizes a store build, rerun production preflight and read the remote code. Use `pnpm dlx eas-cli@latest build --platform android --profile production` without submission. Verify the AAB signer, manifest, permissions, advertising ID, API targets, native libraries and 16 KB compatibility. Confirm the version is unique and strictly above 17 and all track codes.
- [ ] With separate upload approval, use a restricted Play test track. Verify a signed upgrade from 14 with an account, virtual cash, open and closed trades, journal, lesson history, previously unlocked work, saved markets, explicit display choices and unfinished setup. Verify partial ad credits with a compatible signed test fixture. Review the pre-launch report and crash/ANR data.
- [ ] Reconcile the store listing, reviewer access, financial education and simulated-money disclosures, audience, rating, ads declaration, advertising ID, Data safety, public policy, seller file and account deletion against the signed app and active services. Confirm support contact roles and the final EN/AM copy.
- [ ] Obtain explicit approval for any push, merge, configuration change, deployment, upload, submission and rollout. Stage the rollout, monitor startup, sign-in, save failures, order correctness, rewards and Android vitals. Halt expansion on regression. Preserve data and use a higher-code corrective build if necessary.

## Suggested Google Play release notes

**English**

Find your next lesson faster with a nine-season learning path. Practice with virtual money, zoom and pan the chart, and review fees before you trade. Track weekly activity and milestones. The first 10 lessons are free. After each season, you can choose two video ads to unlock the next one. You can always keep practicing without ads.

**አማርኛ**

በዘጠኝ ዙሮች ከተደራጁት ትምህርቶች ቀጣዩን በቀላሉ ያግኙ። በልምምድ ገንዘብ ይገበያዩ፣ ገበታውን ያጉሉ፣ ያሳንሱ ወይም ያንቀሳቅሱ። ግብይቱን ከማረጋገጥዎ በፊት ክፍያዎችን ይመልከቱ። ሳምንታዊ እንቅስቃሴዎንና ያሳኳቸውን ግቦች ይከታተሉ። የመጀመሪያዎቹ 10 ትምህርቶች ነፃ ናቸው። አንድ ዙር ሲያጠናቅቁ ሁለት የቪዲዮ ማስታወቂያዎችን ለየብቻ ለማየት በመምረጥ ቀጣዩን ዙር መክፈት ይችላሉ። ማስታወቂያ ሳያዩም የግብይት ልምምድዎን መቀጠል ይችላሉ።
