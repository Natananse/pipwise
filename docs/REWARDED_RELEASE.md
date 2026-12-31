# Android Learn ads and owner launch checklist

**Status for 1.2.0** — Store profiles have advertising turned off. The Android preview uses Google sample inventory only. Test requests do not earn money. Local configuration checks and fake SDK events exercise the code. They do not establish that a device displayed an ad, that Google approved an app, or that any live unit is earning revenue.

## Compatibility and terms

The installed [React Native Google Mobile Ads package](https://github.com/invertase/react-native-google-mobile-ads/blob/v17.6.1/package.json) is version 17.6.1. Its peer ranges include Expo 58 and React Native 0.88. The project uses the new architecture. The library provides the Expo config plugin, Android native view and UMP bridge. The installed wrapper has an [Apache 2.0 license](https://github.com/invertase/react-native-google-mobile-ads/blob/v17.6.1/LICENSE). Retain its license and notices when distributing. Google’s [Mobile Ads SDK terms](https://developers.google.com/admob/android/terms) and publisher policies apply separately.

## Configuration

Use [Expo configuration](https://docs.expo.dev/workflow/configuration/) and [native autolinking](https://docs.expo.dev/modules/autolinking/) together. The shared resolver in `plugins/adConfig.cjs` feeds `app.config.js` and `react-native.config.js`. Set the same environment for native generation, compilation and Metro. Rebuild from clean generated native files when changing mode or app ID. Do not edit generated native files or use an over-the-air update to activate advertising.

| EXPO_PUBLIC_ADMOB_MODE | Android behavior |
| --- | --- |
| unset, invalid or `off` | The native library and plugin are excluded. No initialization or requests. The checked-in production and TestFlight profiles use this mode. |
| `test` | Android preview and opt-in local testing only. The app ID is Google’s sample `ca-app-pub-3940256099942544~3347511713`. The SDK uses `TestIds.NATIVE` and `TestIds.REWARDED`. Owner units are ignored. |
| `production` | Disabled by default. Requires the production EAS profile, a non-debug binary, explicit owner enablement and valid separate app and placement IDs. Missing or inconsistent configuration disables ads. |

Web and iOS use the no-ad implementation. iOS also excludes the library from autolinking. Expo Go and incompatible Android binaries skip SDK imports. Android test builds use the [official test units](https://developers.google.com/admob/android/test-ads) and delay initial ad measurement. The app refreshes [UMP](https://developers.google.com/admob/android/privacy) at launch. On an eligible Learn request it handles required consent and checks `canRequestAds` before initializing or requesting. A user can revisit available choices in **Settings → Ad privacy options**. Changing choices invalidates cached inventory.

Requests specify non-personalized ads. They carry no learner ID, account information, trade details, images, notes or scores supplied by PipWise. Google may still process IP-derived location, interactions, diagnostics and identifiers. Read the [SDK disclosure](https://developers.google.com/admob/android/privacy/play-data-disclosure) and [PipWise policy](PRIVACY_POLICY_DRAFT.md#ads-and-optional-practice-on-android).

## Review steps

1. Use a clean Android development build. In PowerShell set `$env:EXPO_PUBLIC_ADMOB_MODE = "test"` and run `pnpm exec expo run:android --device` with an Android SDK, JDK and connected phone or emulator. The internal preview APK also has test mode set. Expo Go cannot display these ads.
2. Open Learn in a fresh demo or account. Confirm no first-session ads, even after switching tabs. Complete lessons through 11 without ads. Check that any library lesson opens for practice without changing course credit.
3. Fully quit and reopen the app. Finish a new lesson. Verify that **Watch ad** and **No thanks** are equally visible. Decline, then continue to the next lesson. On another launch try closing a test ad early. Neither action should grant a bonus. With a full test view, confirm that a single earned callback unlocks one trading-fees problem. Check the saved exercise after restarting. The bonus should have no impact on the wallet, leverage, course score or standings.
4. Finish at least two complete chapters. Outside the lesson and bonus, scroll below the learning path. On a screen at least 340 logical pixels wide, check the single labeled native placement between the two most recently listed completed chapter summaries. Confirm the SDK’s test marking, visible attribution, unobstructed AdChoices, media and SDK-handled assets. Switching tabs must not request another ad. See [native policy](https://support.google.com/admob/answer/6239795?hl=en) and [rewarded policy](https://support.google.com/admob/answer/7313578?hl=en).
5. Test signed-in and demo learners independently, English and Amharic, rotation, font scaling, offline use, no fill, consent denied and revoked, leaving Learn during loading, and repeat callbacks. Check for no empty placeholders, forced ads or notices inside lessons, quizzes, orders, charts, Trade, Portfolio, Coach, account setup or Settings. Confirm that a loss never triggers an ad. Record the device, build, screenshots and actual results.
6. Verify the off-mode release separately. Inspect its **merged release manifest** and packaged libraries for the absence of Google Mobile Ads services, providers, app ID, and unexpected advertising ID permissions. For the test artifact check the sample app ID, delayed measurement, permissions, the applicable UMP paths and both test placements. Expo config introspection alone does not verify a signed artifact.

## Owner checklist before live activation

- [ ] Confirm publisher account eligibility, the Android package `io.pipwise.app`, audience, age settings and applicable Google terms. Link the correct published store listing in AdMob.
- [ ] Set a developer website you control in the store listing. Publish the exact AdMob-provided seller record at its root `/app-ads.txt`. Verify crawling and [app ownership](https://support.google.com/admob/answer/14538460?hl=en) in AdMob. Complete the readiness review and resolve policy issues.
- [ ] Create one Android app ID and two distinct units, Native for Learn and Rewarded for the fees exercise. Keep their formats separate. Use the owner’s real IDs only in the reviewed production environment. Never click, request or test live inventory during QA.
- [ ] Configure and publish the applicable European and US state privacy messages in AdMob Privacy & messaging. Test consent decisions and Settings access on registered test devices. Verify the linked privacy policy and all required partner disclosures.
- [ ] Review sensitive categories, advertiser controls, age restrictions and unsuitable financial products. Exclude misleading profit claims and high-risk or inappropriate promotions. Confirm rights to use any market content in an ad-supported app.
- [ ] Review the [Play declarations](GOOGLE_PLAY_RELEASE_CONTENT.md) for each active distribution. Declare **Contains ads** for an ad-enabled app. Reconcile **Data safety**, **Advertising ID**, **Financial features**, target audience and content rating against actual data flows, the signed manifest and all distributed versions. Update the public policy and reviewer instructions before release.
- [ ] iOS currently excludes ads and has no advertising tracking prompt. Before any future iOS integration, review [Apple privacy and tracking requirements](https://developer.apple.com/app-store/user-privacy-and-data-use/), privacy manifests, App Store privacy labels and tracking permission before tracking or accessing IDFA. UMP does not replace App Tracking Transparency.
- [ ] After approval, configure `ADMOB_ANDROID_APP_ID`, `ADMOB_ANDROID_NATIVE_UNIT_ID` and `ADMOB_ANDROID_REWARDED_UNIT_ID` with the same publisher. Only the owner should change the production profile to `EXPO_PUBLIC_ADMOB_MODE=production` and set `ADMOB_PRODUCTION_ENABLED=1` in that build environment. Keep these values available throughout native generation and compilation. Re-run release checks, rebuild and inspect the artifact. Leave preview on test and iOS off.

## Reporting

Use [AdMob reports](https://support.google.com/admob/answer/2751663?hl=en) by **ad unit** and day. Review requests, matched requests, match rate (fill), impressions, show rate, observed eCPM and estimated earnings separately for Native and Rewarded. A matched request may never become an impression. No custom event collector or additional tracking SDK is needed.

For each placement, estimate revenue as `impressions × eCPM ÷ 1,000` and then sum placements. For example, if 1,000 users generate 3,000 native impressions and 200 rewarded impressions in one month, illustrative eCPMs of $1 and $5 give $3 + $1 = $4 for that month. These assumptions are arithmetic examples only. Each learner can earn the local bonus once, so the number of new eligible learners matters. A count of registered users cannot establish impressions, actual prices or earnings.

## Release notes

**English** — All 83 lessons and practice trades are free. Continue your course without watching ads. In eligible Android builds, Learn can show a labeled ad between completed chapters and an optional extra exercise after a lesson.

**አማርኛ** — ሁሉም 83 ትምህርቶችና የግብይት ልምምዶች ነጻ ናቸው። ማስታወቂያ ሳይመለከቱ ትምህርትዎን ይቀጥሉ። በአንዳንድ የአንድሮይድ ስሪቶች በተጠናቀቁ ምዕራፎች መካከል ማስታወቂያ ሊታይ ይችላል። ከትምህርት በኋላ ተጨማሪ ልምምድ መምረጥ ይችላሉ።

For the ads-off release, use only the first two sentences in each language. Have a fluent reviewer check the Amharic copy before publication.
