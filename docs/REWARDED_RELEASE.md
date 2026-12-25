# PipWise 1.1.0 for Android

Release candidate for `io.pipwise.app`. The native ad integration needs a new Android build. Publishing the website or shipping a JavaScript update alone cannot add the SDK to the previous app.

## Release notes

**English**

Start with 10 free lessons. After each set of 10, you can watch two video ads to unlock the next set. Choose each video separately. Your progress stays on this device. If you skip an ad, you can still review unlocked lessons and use the simulator.

**አማርኛ**

የመጀመሪያዎቹን 10 ትምህርቶች በነፃ ይጀምሩ። በእያንዳንዱ ዙር 10 ትምህርቶችን ሲያጠናቅቁ፣ ሁለት የቪዲዮ ማስታወቂያዎችን በማየት ቀጣዮቹን ትምህርቶች መክፈት ይችላሉ። እያንዳንዱን ቪዲዮ ማየት ወይም መዝለል የእርስዎ ምርጫ ነው። ያሉበት ደረጃ በዚህ መሣሪያ ላይ ይቀመጣል። ማስታወቂያውን ቢዘሉም የከፈቷቸውን ትምህርቶች መከለስና በሲሙሌተሩ መለማመድ ይችላሉ።

## Review steps

1. Open **Learn** in a fresh Android demo. Lessons 1–10 are free. Complete them, then select lesson 11. Confirm the offer names the next season and explains that it takes two videos. Decline and verify that prior lessons and practice remain available.
2. On a test build, opt in to the first ad. Confirm one credit after the SDK reward event. Restart the app and confirm that credit remains. The second video requires another tap. Closing early without earning a reward, losing connectivity or receiving no ad must preserve existing credits and allow retry.
3. Earn the second credit. Lessons 11–20 should open immediately and remain available after a restart. There are eight unlocks, ending at lessons 81–83. Access stays with the learner on this device while local records remain. No cash, transferable credit or purchase is involved.
4. Check both languages, demo and account separation, and an upgrade with prior lesson progress. Verify that web and iOS do not offer Android ads. Include the lesson steps in Play reviewer instructions alongside the [account access details](GOOGLE_PLAY_RELEASE_CONTENT.md#app-access-for-google-play-reviewers).

## Before rollout

- **AdMob.** Verify the Android app ID and rewarded unit ID, one lesson credit per completion, Video only and [Ad pods off](https://support.google.com/admob/answer/7372450?hl=en). Each [rewarded ad](https://support.google.com/admob/answer/7313578?hl=en) needs a separate choice. Never ask for clicks or installs. A review in progress can limit ad availability.
- **Consent.** Publish applicable messages in AdMob → Privacy & messaging. Test [Google UMP](https://developers.google.com/admob/android/privacy) at launch, the form when required, and **Settings → Ad privacy options** where applicable. Check that ad requests wait for a user tap and `canRequestAds`. [Non-personalized ads](https://support.google.com/admob/answer/7676680?hl=en) may still use identifiers for reporting and frequency limits.
- **Public pages.** Deploy the [updated policy](PRIVACY_POLICY_DRAFT.md). Check the [public copy](https://pipwise--beta.expo.app/privacy-policy) without signing in and verify that the developer website still serves [app-ads.txt](../public/app-ads.txt) at its root.
- **Play Console.** Set [Contains ads](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en) to Yes. Review the signed manifest for `com.google.android.gms.permission.AD_ID` and complete the Advertising ID declaration. Update [Data safety](GOOGLE_PLAY_RELEASE_CONTENT.md#android-advertising-services) from the [SDK disclosure](https://developers.google.com/admob/android/privacy/play-data-disclosure), actual provider configuration and all active builds. Check the content rating and reviewer access.

## Build checks

Use Node 24 and pnpm 11.20.0 with the configured public service URLs. Run the local checks before the corresponding [Expo builds](https://docs.expo.dev/build/eas-json/).

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm beta:check --profile preview --platform android
pnpm beta:check --profile production --platform android
```

| Profile | What to check |
| --- | --- |
| Preview APK | Build with `pnpm dlx eas-cli@latest build --platform android --profile preview`. Confirm `EXPO_PUBLIC_ADMOB_LIVE=0` and [test ads](https://developers.google.com/admob/android/test-ads) on a device. Expo Go cannot test this native integration. |
| Production AAB | After preview passes, build with `pnpm dlx eas-cli@latest build --platform android --profile production`. Verify `EXPO_PUBLIC_ADMOB_LIVE=1`, version 1.1.0, a higher version code and the existing upload certificate. Test the Play-delivered build on a registered test device using test ads only. |

After rollout, check AdMob requests, impressions and estimated earnings separately. Test ads do not generate reportable earnings.
