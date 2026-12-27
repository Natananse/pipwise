# PipWise release archive

For 1.1.0 use the [new release report](PIPWISE_1_1_RELEASE.md). The following status was recorded before publication of build 14. Do not submit the archived builds.

## Free Android candidate, 13 December 2026

**Use [production build 14](https://expo.dev/accounts/natananse/projects/pipwise/builds/13872080-b736-4eef-91ee-7420f5000d8b) for the next Play review.** [Download the signed Android App Bundle](https://expo.dev/artifacts/eas/JE6M7r2ROkukyRnsc6tzQoXqVyZ5bE6k7aOwr3ihqVQ.aab). EAS finished at 18:53 Addis time. This app has **not been submitted**. The owner reports production access. Play Console, existing version codes, reviewer access and the pre-launch report were not independently inspected.

| Check | Observed result |
| --- | --- |
| Identity | `io.pipwise.app` · 1.0.0 · code **14** · 71,536,011 bytes · minimum API 24 · target API 36. The production profile increments the remote version. Build 14 supersedes build 13. It fixes interrupted email verification, avoids requesting two signup codes and limits journal arithmetic to ten significant digits for display. |
| AAB SHA-256 | `3007222717316e9f6d9b3c7012ed77146a35dcdb2fc11684565a33602b633737` |
| Upload certificate SHA-256 | `7E:3F:2F:90:C1:86:EA:CE:47:22:16:F9:C9:04:E7:6D:6A:82:90:CB:18:8C:88:E7:EA:00:66:E8:5F:6F:1C:24` matches builds 11 and 13. The Play app signing key can differ. |
| Release source | EAS records `40f9289` plus local changes. The candidate archive matched the source, plugins, app config, EAS config, package manifest and lockfile. One later interface change to the deletion page makes **Verify email** the main button and hides the password sign-in button while a code is pending. It is live on the website and in the working tree. The Android bundle shows both actions on this screen. Its regular sign-in and Settings deletion flows are unchanged by that interface edit. |
| Permissions | Only Internet, vibration and the app's own signature-protected dynamic receiver permission. No billing, install referrer, storage, overlay or biometric permission. The packaged client contains no paywall route, RevenueCat SDK markers or account-derived invitation codes. |
| Android privacy | Backup, full backup content and cleartext traffic disabled. The manifest references `@xml/pipwise_private_data`. Android's resource tool confirmed all nine storage exclusions in both cloud backup and device transfer in each of the three generated base APK variants. |
| Native libraries | Bundle configuration requests 16 KB ZIP alignment. All 25 arm64-v8a and 25 x86_64 libraries passed the [64-bit ELF alignment check](https://developer.android.com/guide/practices/page-sizes). On each legacy 32-bit ABI, 7 of 25 libraries met that stricter threshold. |
| Build checks | Expo 58.1.3 and React Native 0.88.2. Frozen pnpm 11.20.0 install, uncached lint, typecheck, 792 tests on the Android source, Expo Doctor 20/20, Expo dependency check, Android production preflight, and web export passed. Lint, typecheck and 793 tests passed after the website change. See the [existing Neon Auth peer warning](PIPWISE_UPGRADE.md#phase-7-checks). |
| Hosting | Expo alias `beta` now serves `40bpc1g28e`. The previous version was `6amu3qc002`. The prior deployment remains available for rollback. The [privacy policy](https://pipwise--beta.expo.app/privacy-policy) and [account deletion page](https://pipwise--beta.expo.app/delete-account) loaded publicly. All 10 policy headings and 31 paragraphs matched the app. The deletion instructions include email assistance and other-device cleanup. Connected AI reported unavailable. All six browser scripts matched the export. The four private endpoints returned 401 to unauthenticated requests. |
| Account data | Local PostgreSQL with synthetic Auth records passed role, expiry, concurrent quota, deletion, isolation and rollback checks. The live [retention job](RETENTION_SCHEDULER_SETUP.md) logged seven successful runs from 7–13 December with zero rows removed. |

### Artifact and device verification

Bundletool 1.18.3 validated the AAB. Jarsigner reported a verified archive with warnings about a self-signed certificate, PKIX trust, no timestamp, unprotected file metadata and a manifest unavailable to sequential JarInputStream reads. A separate Java JarFile check read all 1,373 payloads and verified each against the expected upload certificate. The ZIP integrity check passed. The original signed AAB was copied byte for byte. Android's `zipalign -c -P 16 4` passed on the three master, three arm64 and three x86_64 split variants.

An Android 17 emulator with 16,384-byte memory pages ran APK splits generated from the signed bundles. Both installations used the same temporary QA key. Upgrading from build 13 to 14 preserved a completed answer, the bookmark, lesson position and the $10,000 virtual balance. The PW21 fee challenge opened from Learn. Replay advanced from 40 to 41 revealed candles. See [five build 14 screenshots](../assets/play-store/screenshots/build-14/).

A simulated 100-unit EUR/USD purchase at 1.08482 closed manually at 1.08501. The journal showed a $0.019 gain before fees. Subtracting $0.0216964 and $0.0217002 yielded −$0.0243966. The offline explanation rounded the loss to $0.02. A reflection saved and the $9,999.98 balance survived a cold restart. The paused full-screen chart retained the same price through rotation, switching from one-minute to five-minute candles and returning to Trade.

After clearing the isolated emulator's app storage, language selection and three questions led to **Before you practice**. The notice remained after a forced restart until acknowledged. The registration privacy sheet, recovery code entry, and the deletion page's ownership form and 30-day email option opened. No real credentials were used on the emulator. No crash or application-not-responding exit was found for the app.

### Live account test

A new disposable account was tested on the public [deletion page](https://pipwise--beta.expo.app/delete-account). The owner entered both codes directly in the form. Email verification, password sign-in, recovery with a new password and automatic sign-in succeeded. The first recovery attempt on the final form was rejected, then a retry worked. Verification messages arrived in Gmail Spam. The recovery message arrived outside Spam. Check the newest message for the current step.

The test checked the displayed identity and the verified account ID before confirming. Lowercase confirmation was disabled. The service accepted a single deletion request with the exact confirmation. A read-only check found zero matching users, sessions, pending codes, profiles, feedback and usage records. The account had no profile, feedback or usage rows before deletion, so removal of populated rows was tested with synthetic data only. A separate mobile browser simulation checked stale-session reauthentication and preservation of unrelated accounts and demo records.

### Before submission

1. On a physical phone, test actual email delivery, Google and email sign-in, recovery, session restoration and private feedback. Test in-app deletion with disposable data and confirm that its feedback rows are removed. Check the email fallback. Preserve the reviewer account.
2. Check the [Play Console guide](GOOGLE_PLAY_RELEASE_CONTENT.md), including reviewer credentials, Data safety, financial features, the adult audience, ads, content rating and the public links. Confirm that 14 exceeds all previously uploaded version codes and that the upload certificate matches Play Console.
3. Review the Play-generated installation and pre-launch report before rollout. Include real-device chart gestures, keyboard, large text, TalkBack and Amharic layout.

<details>
<summary>Historical snapshot from 10 November 2026</summary>

**Android release builds and backend setup are complete. Physical-device acceptance and Google Play publishing remain.** The current APK and AAB include the chart loading, inspection, browser scrolling and Trade navigation-clearance fixes. Settings still shows **Trade UI: Rotate 1**; use the actual native build number to distinguish the new APK.

## November artifacts

| Artifact | Result |
| --- | --- |
| Standalone Android preview | **1.0.0 / code 10**, finished 10 November at 11:51:56 Addis. [Build](https://expo.dev/accounts/natananse/projects/pipwise/builds/d0b9c653-b346-42bf-be36-850f96c0014d) · [Download APK](https://expo.dev/artifacts/eas/SiUgkTm_wLmFtk8UiLlSHfjqQpph_-J_Mclhy3VDofg.apk) |
| Google Play candidate | **1.0.0 / code 11**, finished 10 November at 12:06:47 Addis. [Build](https://expo.dev/accounts/natananse/projects/pipwise/builds/56b3c615-4c57-4b4c-88b8-a07bed13ef6a) · [Download AAB](https://expo.dev/artifacts/eas/6uYDi2HwfOdQiqdsDUXiJ8AE6PngqpC96LSkNZ1JAdI.aab) |
| Downloaded artifact checks | Both have package `io.pipwise.app`, min API 24, target API 36, the expected release signer and matching compiled application bundles. All 50 arm64/x86_64 native libraries pass the recorded 16KB checks. [Full evidence and limits](ANDROID_RELEASE_VERIFICATION.md) |
| Source provenance | EAS records base `f7288c3` with the submitted working-tree changes. The selected app/dependency hashes still match the validated source, subsequently committed locally as `5a41b8f`. Later documentation, workflow and private environment updates do not change the compiled client. |

APK 8 and AAB 9 are historical and lack these chart/navigation fixes. Existing emulator captures and store screenshot candidates came from APK 8; they do not establish acceptance of APK 10. Nothing was submitted or published to Google Play.

## Completed verification

| Check | Result |
| --- | --- |
| Lint / TypeScript | Pass, final 10 November rerun |
| Repository tests | All **83 test files** pass, including chart loading, gesture/renderer, navigation-clearance, auth, simulator and retention regressions |
| Expo Doctor | **20/20** pass with `EXPO_NO_DOTENV=1`; direct SDK-compatible dependency check also passes |
| Android, iOS and web exports | Pass; validated export used for the deployed web/API release |
| Preview / production Android preflight | Pass using local and actual remote public settings without printing values |
| Mobile cloud environment | Five public project variables; no account-level variable assignments returned. Private server credentials remain outside mobile build profiles. |
| Production database | Tested SQL applied at **12:00:08 Addis**. All 20 privilege assertions and actual scoped-role queries pass. Existing rows and owners are preserved. [Evidence](DATA_LAYER_VERIFICATION_2026_11_10.md) |
| Recovery and rollback | Durable recovery branch `br-small-cherry-zapghtfk` has no expiry. Separate validation branch tested functional behavior, contention and rollback; scoped queries are rejected after rollback. Retain recovery material until acceptance. |
| Hosted web/API | The 10 November deployment **`zi2wl6zxa1`** passed 13 route, preflight and client-asset checks. Its uploaded manifest matched the reviewed environment and contained no owner DB URL, SMTP secret or Google client secret. [Service evidence](SERVICE_DEPLOYMENT_VERIFICATION_2026_11_10.md). On 13 December, the [privacy policy update](GOOGLE_PLAY_RELEASE_CONTENT.md#before-sending-the-app-for-review) moved beta to **`uwiphfhbkm`**. |
| Legacy hosting cleanup | All seven obsolete/unused workers retired; inventory now contains only the accepted beta deployment. Private rollback archives are retained. Cached public assets are separate from worker retirement. |
| Email relay | Frankfurt `authmail` deployment **4** uses `app_runtime`. Actual native-runtime database access and SMTP TLS/authentication pass. Temporary diagnostics were removed. No test email was sent. |
| Auth configuration | Existing custom Google credentials, OTP verification, PipWise branding, signed OTP webhook and trusted beta origin verified; production localhost access is disabled. Real user interaction still needs the phone checks below. |
| Retention | Native `retention` deployment **2**; approved nightly trigger enabled for **04:17 Addis**. Execution records showed successful scheduled runs from 7 through 13 December with zero eligible records removed. [Scheduler evidence and monitoring](RETENTION_SCHEDULER_SETUP.md) |
| Scheduler handoff | GitHub Actions is manual-only on `main` in [commit `aac7677`](https://github.com/Natananse/pipwise/commit/aac7677b8d417202ec14bcf7d095bf21eab7df01). All four historical runs were complete before handoff; its old cron is removed. |

The role credentials are saved in ignored, mode-0600 `.env.server-runtime`, `.env.retention` and `.env.migrator`; the migrator is operator-local. Local API development also has the scoped runtime setting. No secret values belong in reports, Git or the client bundle. Preserve private operator/recovery files.

## November follow-up list (superseded)

1. Install **APK 10** on a physical Android phone. Confirm Settings reports build 10, then complete [rotation/full-screen/keyboard checks](TRADING_ROTATION.md#phone-acceptance) and [chart gestures](CHART_GESTURE_STAGE_1.md#phone-acceptance-checklist), including saved wallet/P&L, cutouts, large text and reduced motion. No device or browser UI surface was available in this session; no new native painting or measured-frame-rate pass is claimed.
2. With controlled accounts, check actual email receipt, Google/email sign-in, recovery, session restoration, profile/feedback and in-app/public account deletion on the installed app. SMTP authentication, source tests and isolated SQL tests do not prove inbox delivery or browser-return behavior. [Smoke checklist](BETA_TESTING.md#7-release-smoke-test)
3. Read the [verified December cleanup results](RETENTION_SCHEDULER_SETUP.md#read-only-verification-on-13-december-2026).
4. Complete the applicable Play Console account, testing and policy requirements using [release content](GOOGLE_PLAY_RELEASE_CONTENT.md). AAB 11 is now superseded. Verify that the new release code exceeds every code already uploaded for this app. Signing verification does not establish Play approval or Play-generated split behavior.

The APK runs without Metro, a cable or this computer. Online features use the deployed services. Future hosting deployments must use `EXPO_NO_DOTENV=1` with the reviewed private server environment so local operator credentials cannot enter an immutable worker. Automatic AI, paid products, live provider feeds and future iOS distribution remain outside this free Android release.

</details>
