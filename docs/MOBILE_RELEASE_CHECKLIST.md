# PipWise release checklist

The changes are local. No store submission, production deployment or live ad request was made. This checklist separates the checks for every release from the additional steps for an Android release with ads. See the [verification report](MOBILE_UPGRADE.md) and the [detailed AdMob guide](REWARDED_RELEASE.md).

## Account, data and service configuration

- [ ] Confirm the intended Expo project, Android package `io.pipwise.app`, signing credentials, release track and build number. Review remote EAS settings for each platform. The preview profile uses the production environment with the test ad mode override. Use a designated test account and avoid production data in QA.
- [ ] Confirm the existing public API origin, authentication return URLs, Google sign-in certificates, support address, deletion page and privacy policy against the exact build. Keep secrets on the server. Leave unused provider and connected image-review services disabled. Offline practice, image preview and manual ChatGPT handoff work independently.
- [ ] If cloud sync is offered, back up the existing service and deploy the compatible snapshot validator **before** clients sync trades with new fields. Test old and new snapshots on a staging service first. Verify restore, conflict handling, sign-out, switching owners and local cleanup. Keep old wallets, balances, journal entries, course progress and replay records intact. Do not overwrite a newer server copy during rollback.
- [ ] Verify permission for each commercial data source separately. Keep the TradingView block in place for ad-enabled builds until permission is documented. Do not enable raw feeds without distribution rights. Review the [data terms and dependency notes](MARKET_DATA.md).
- [ ] Review both languages, especially remaining English-only replay and challenge text. Confirm the virtual-only disclosures, consent copy and fee examples against the [simulator rules](SIMULATOR_RULES.md).

## Native sign-off before distribution

- [ ] From a fresh checkout use pnpm 11.20.0 and run `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm dlx expo-doctor` and `pnpm beta:check --profile preview` with the reviewed environment.
- [ ] Create an internal Android test APK in the approved EAS account using `pnpm dlx eas-cli@latest build --platform android --profile preview` when build access and quota are confirmed. Keep this profile on Google sample ads. Expo Go can check the ordinary interface but does not contain the ad SDK.
- [ ] Inspect the merged Android manifest and libraries in the built artifact. Check the preview sample app ID, delayed measurement, media and storage restrictions, and actual advertising ID permissions. Check the ads-off artifact separately for unwanted ad services, providers or identifiers. Record the build number and device results.
- [ ] On an Android phone, test Photos and Files with content URIs, missing MIME types, permission denial, cancel and retry, invalid files, large images, resizing and CSV or JSON restrictions. Check offline preview, replacement and removal, local profile photos after relaunch, account switching during a selection and explicit consent before any connected review.
- [ ] Exercise keyboard entry, rotation, display cutouts, large fonts, reduced motion, TalkBack, edge gestures, chart pan and zoom, full-screen exit and both navigation modes. Check that dismissing navigation over Buy never opens or submits a ticket. Repeat supported flows on iOS with VoiceOver and on the web with a keyboard.
- [ ] On a test wallet, compare the EUR/USD fixture with both leverage settings. Exercise shorts, missing marks, old reminder-only trades, automatic exits, stop-out, restart, interrupted storage and recovery. Confirm no duplicate trade or reward and no activity on a production account.
- [ ] Verify the [privacy text](PRIVACY_POLICY_DRAFT.md) and [store disclosures](GOOGLE_PLAY_RELEASE_CONTENT.md) against every distributed build. Review financial features, age targeting, content rating, Data safety, Advertising ID and Contains ads. Keep iOS advertising off. Recheck App Store privacy labels, privacy manifests and tracking requirements before any future change.
- [ ] Obtain explicit release approval before uploading a store build, publishing an update or changing any production service. Review rollback and restore procedures first.

## Additional owner steps for Android ads

These steps can remain pending for an ads-off release. Test inventory generates no revenue.

- [ ] Confirm the AdMob publisher account, audience rules, advertiser category restrictions and financial promotion controls. Link the correct Play listing when eligible. Set a verified developer website, host the exact publisher record at `/app-ads.txt`, verify ownership and complete the readiness review.
- [ ] Configure privacy messages for relevant regions. Test UMP on registered devices for consent, refusal, unavailable consent, revocation in Settings and offline behavior. Confirm no requests occur unless UMP permits them. Disclose actual SDK data use in the public policy before release.
- [ ] With Google test inventory only, verify no first-session placement. On a later launch finish a lesson to test the optional bonus. Test dismissal, repeated earned events, early exit, no fill and full completion. Confirm the only reward is one extra practice problem. No currency or course credit changes.
- [ ] Complete two chapters and inspect the single Learn placement on a supported width. Check attribution, visible AdChoices, the test marking, no refresh on tab changes and no ads on trading, account, quiz or lesson screens. Save device screenshots. Never click live inventory for testing.
- [ ] Create an Android app ID and distinct Native and Rewarded unit IDs. Keep store profiles off until **separate explicit approval for live ads**. Only then configure the reviewed production environment as described in [AdMob setup](REWARDED_RELEASE.md#owner-checklist-before-live-activation), rebuild and inspect the signed artifact. Keep preview on test and Expo Go, web and iOS ad-free.
- [ ] After any approved launch, review requests, matched requests, impressions, fill, show rate, eCPM and estimated earnings separately by unit in AdMob. Estimate each placement from impressions multiplied by eCPM divided by 1,000. The number of registered users alone cannot predict earnings.
