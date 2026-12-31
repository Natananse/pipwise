# PipWise Play Console content

## Before sending the app for review

Use the [Android AdMob checklist](REWARDED_RELEASE.md). The checked-in 1.2.0 production profile has ads off. The Android preview uses Google test ads only. All 83 lessons and practice trading stay free. Confirm the actual bundle and all published versions before submitting declarations.

The checks below from 13 December 2026 apply to the previous version. Publish and check the revised policy before rolling out Android 1.2.0.

- Compare the [public policy](https://pipwise--beta.expo.app/privacy-policy) with the [in-app text](../src/lib/legal.ts) and [Markdown copy](PRIVACY_POLICY_DRAFT.md). Check the Android ads section without signing in.
- The [account deletion page](https://pipwise--beta.expo.app/delete-account) offers email assistance and sign-in for self-service deletion. It explains local data, account deletion and retention without referring to subscriptions. A live disposable account passed email verification, sign-in, password recovery and self-service deletion on this page. The verification email arrived in Gmail Spam. Check the latest message for each step. This account had no saved feedback or usage.
- Production access is available according to the owner. Confirm the current Play Console declarations, reviewer credentials and any release notices before submission. No Console settings were changed.

- Build a new signed Android 1.2.0 AAB. Confirm the upload certificate, a version code above all previous uploads and the Play-delivered installation. The [build 14 evidence](FINAL_RELEASE_STATUS.md) predates this integration.
- In **App content → App access**, supply [review instructions and working credentials](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en) for restricted features. Provide an already verified reviewer-only account with disposable content. Validate access without personal devices, one-time codes or payments. Keep credentials in the Console. Include a separate disposable account for deletion testing if needed.
- Confirm the final [privacy policy and Data safety entries](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) match all active builds and enabled SDKs. Keep the hosted policy in sync with future releases. Test **Profile → Profile settings → Delete account** and the [external deletion flow](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) using only disposable accounts. Verify removal of account-linked reports and usage. Check retention jobs, other processors and any legal exceptions.
- When an AI provider is enabled, test **Report AI response** directly below a chart photo review and a trade explanation. Confirm authenticated receipt, retry, cancellation and account deletion. Assign a reviewer to process these private reports and use them to improve safeguards. Test generated output against [Google Play’s AI content rules](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en) before enabling the service.
- The course includes English and draft Amharic activities. Have a fluent speaker review the Amharic, including longer strings on a phone. The other setup languages use the English course. Avoid claiming full-app translation.

### Historical checks for build 14 on 13 December 2026

- The frozen pnpm install, Android production preflight and all 20 Expo Doctor checks passed. Build 14 passed lint, typecheck and 792 tests. The final website and working tree passed lint, typecheck and 793 tests after the verification button change. The existing Better Auth peer version warning is documented in [the upgrade notes](PIPWISE_UPGRADE.md).
- Expo exported Android, iOS and web. The client bundles contained no RevenueCat SDK or paywall route. In a fresh mobile browser with mocked sign-in, the privacy and deletion pages opened without login. Onboarding, demo chart pause and resume, full screen, switching timeframe in landscape, Profile, Settings and a local candle study worked.
- The signed AAB targets [Android API 36](https://developer.android.com/google/play/requirements/target-sdk). It requests Internet, vibration and a signature permission specific to PipWise. Billing, install referrer, broad storage, overlay and biometric permissions are absent. Cleartext traffic and backup are disabled. The compiled cloud backup and device transfer rules each exclude all nine configured storage domains. All 50 64-bit libraries passed [16 KB page checks](https://developer.android.com/guide/practices/page-sizes).
- A 16 KB Android 17 emulator ran locally signed splits generated from the production bundle. The build 13 to 14 update kept a completed lesson, bookmark and demo balance. The fee puzzle, replay, chart rotation, virtual order and close, journal arithmetic and saved reflection were checked. Verify native sign-in, recovery, feedback and in-app deletion on a phone. The website now places Verify email directly below the code field. In the Android deletion form, scroll past the password sign-in button to Verify email. These checks did not include submission to Play.

## Store listing for owner review

| Play field | Value |
| --- | --- |
| App name | PipWise |
| Package | `io.pipwise.app` |
| Listing language | English |
| Suggested category | Education |
| Price | Free |
| Support and privacy contact | `pipswise1@gmail.com` |
| Privacy policy | [https://pipwise--beta.expo.app/privacy-policy](https://pipwise--beta.expo.app/privacy-policy) |
| Account deletion | [https://pipwise--beta.expo.app/delete-account](https://pipwise--beta.expo.app/delete-account) |

**Short description**

```text
Learn how markets work with chart exercises and a virtual trading simulator
```

**Full description**

```text
A price moves in your favor. Did you still lose money after fees? In PipWise, you can work through the numbers, try a different decision and see how the result changes.

Learn one concept at a time
Explore 83 lessons across nine chapters. Learn to read candlesticks, compare position sizes and understand risk. Answer quizzes, bookmark lessons and try a daily puzzle. All lessons and trading practice are free. To try the fee exercise, open Analyse, choose More & codes and enter PW21.

Practice with virtual funds
Start with a guided example or practice in seven simulated markets. Check the cost of an order before confirming it. Close a position manually in Portfolio and see how the entry and exit fees affected your result. Record your plan and review it in your journal.

Try a virtual challenge with a separate practice balance and loss limits. There are no cash prizes or funded accounts.

Study a chart one candle at a time
Use a simulated replay or import a CSV or JSON candle file. Record a decision before revealing the next candle. Optional TradingView charts are separate from the simulated prices used for practice orders. Availability and delays vary by provider.

Review your progress
Look back at your first answers and review a week of simulated trades. Choose whether to share a puzzle or a short learning report.

You can practice without creating an account. Sign in to manage a profile and send private feedback. Practice records stay on your device and do not sync between devices. Clearing app storage can erase them. Accounts, provider charts and online support need internet access.

PipWise is for adults aged 18 and over. It provides education and simulation only. It does not accept deposits, execute brokerage orders or provide personalized financial advice. Virtual funds have no cash value. Simulated performance does not predict real results.
```

Use the [English and Amharic release notes](REWARDED_RELEASE.md#release-notes) for Android 1.2.0.

[Google’s listing fields](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en) allow 30 characters for the name, 80 for the short description and 4,000 for the full description. Check every active translation and screenshot against the final app. Leave out profit promises, real-money trading, broker matching, referral payments, guaranteed real-time prices and connected AI reviews. The [coach status endpoint](https://pipwise--beta.expo.app/api/chart-coach) returned `available: false` on 13 December 2026.

## App access for Google Play reviewers

Choose **Some or all functionality is restricted** in **App content → App access**. The demo covers local practice. Profile editing for an account, private feedback and deleting an account require sign-in. Enter a dedicated, verified email account and its password directly in the Console credential fields. Keep the password out of this file, release notes and screenshots. Confirm the account works repeatedly, from another location and without an inbox, one-time code or personal device. See [Google’s review access requirements](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en).

**Additional instructions in English**

```text
Choose English, complete setup and accept Before you practice. Sign in with the supplied account. From demo, use Profile → gear → Leave demo mode → Confirm. Profile settings include feedback, privacy and account deletion. In Learn, complete the lessons in order. You can also open Lesson library and choose Practice without credit for any lesson. No ad is required to progress. All trades use virtual funds.
```

Test these paths from a clean installation before supplying the credentials.

- **Demo** — After setup, read **Before you practice**, tap **I understand · Continue** and select **Practice with $10,000 virtual funds**. Return through **Profile → gear → Leave demo mode → Confirm** to test email sign-in.
- **Learn** — [Review the placements](REWARDED_RELEASE.md#review-steps) in the Android test build. If submitting an ad-enabled release, mention one labeled ad between completed chapters and one optional ad for a bonus exercise after a lesson. Leave those placements out of the listing when ads are off.
- **Exercises** — Open **Analyse → More & codes**, enter `PW21` and tap **Open code**. For a sample chart, choose **More & codes → Five-candle practice → Market desk chart studies**. With no configured Android market feed, check that the chart displays **SAMPLE DATA**.
- **In-app deletion** — With a disposable account, open **Profile → gear → Delete account**. Review the identity, confirm and re-authenticate if prompted. Confirm the original account can no longer sign in. Reopen the app and verify the demo and other accounts retain their records.
- **Web deletion** — On a browser with no prior session, open the public deletion link. Sign in with a second disposable account, check the identity, type `DELETE` and choose **Permanently delete account**. Check the email fallback and verify the removal of account-linked records. Local files on other devices need separate cleanup.

Keep the primary reviewer account available throughout review. If supplying credentials for a destructive test, label a separate disposable account in App access. [Google requires account deletion paths both inside and outside the app](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en). Check the public pages without signing in from outside the development environment. The [policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) must be publicly readable and match the installed version, including the developer, support contact, data use, retention and deletion.

## Data safety review for the intended release

Use **App content → Data safety**. These are draft answers for the current free Android release. The public form must cover all active versions, regions, embedded content and SDKs. Check [Google’s definitions for collection, sharing and purposes](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) against the signed build and provider settings before certifying.

| Question | Answer to review |
| --- | --- |
| Does the app collect or share any listed data types? | **Yes.** Account and feedback services process data off the device. Include Google advertising services for ad-enabled builds. |
| Encryption in transit | The client uses HTTPS. Confirm all transfers, including hosted charts and provider integrations, before answering **Yes**. Local practice storage is unencrypted. |
| Account creation | Email and password with email verification for new accounts. Select the username and password option and **OAuth** if Google sign-in is offered. No phone login or SMS. |
| Account and data deletion | Use the public deletion link above. The web flow was verified with a disposable account. Check in-app deletion and the email fallback before confirming support. |
| Deleting some data without deleting the account | On a disposable account, open **Profile → Edit**, clear the optional phone number, tap **Save profile** and verify the number stays blank after signing in again. Confirm the scope of any separate request path for collected data before answering. Deleting a local journal entry alone cannot verify this. |
| Independent security review | No independent validation was established. Leave the certification unclaimed. |
| Advertising or marketing | Review every active build. The default store profile excludes Google Mobile Ads. For ad-enabled builds include applicable Google collection and sharing, including non-personalized ads. |

### Account and feedback data

For the following retained records, select **Collected** and **No** for ephemeral processing. Mark collection **Optional** when every user can use local practice without supplying that data. Email signup requires a name, email and country or region. Phone number and sending feedback are optional even with an account.

| Data type | What leaves the device | Purposes |
| --- | --- | --- |
| Personal info → Name | Full name at signup and profile updates | App functionality, account management |
| Personal info → Email address | Login, verification and recovery address | App functionality, account management, fraud prevention and security |
| Personal info → User IDs | Account identifier used for authorization, feedback and deletion | App functionality, account management, fraud prevention and security |
| Personal info → Phone number | Optional profile contact number | App functionality, account management |
| Personal info → Other info | User-selected country or region and authentication information | App functionality, account management, security for authentication |
| App activity → Other user-generated content | Private feedback text, category and rating linked to the account and report ID | App functionality and analytics for diagnosing problems and improving the app |

See [sign-in](../src/lib/neonAuth.ts), [account details](../src/server/accountDetailsApi.ts), [feedback fields](../src/lib/feedback.ts) and [feedback storage](../src/server/feedbackApi.ts). Feedback also includes app version, platform, language and submission time. The [retention job](RETENTION_SCHEDULER_SETUP.md) ran successfully each day from 7 through 13 December 2026, with zero deletions. A separate local test confirmed expiry handling with synthetic records. Monitor missed runs. Check that deleting a disposable account removes its feedback and review usage before the scheduled expiry.

### Android advertising services

For ad-enabled builds review [Google’s SDK disclosure](https://developers.google.com/admob/android/privacy/play-data-disclosure) against the exact release dependencies, consent configuration and signed app. Include applicable **Collected** and **Shared** answers for approximate location inferred from IP, app interactions, crash logs and diagnostics, and device or other IDs. Check account identifiers where applicable. Map the actual purposes to advertising or marketing, analytics and fraud prevention or security. Verify which data is sent at startup, before an ad loads and when the learner declines. The native ad can load without a rewarded opt-in. Launch-time consent checks and SDK collection need separate review.

### Provider and data classification checks

| Check | How to decide |
| --- | --- |
| Photos and videos → Photos | Google sign-in can provide a profile image URL retained by Neon Auth. Verify the photo data processed by Google and the Auth service. If photo data is collected, disclose optional account management and app functionality. The separately selected profile photo or illustrated avatar stays on-device. Verify that profile photos are excluded from backup and advertising flows. |
| Device or other IDs and location | Authentication sessions include identifiers, IP addresses and user-agent information. Check whether any values identify an app installation, device or browser. Declare identifiers used that way and any location inferred from IP addresses. The app does not request GPS access. |
| App info and performance → Diagnostics | Review the actual technical context saved with support reports. Declare collected performance diagnostics used for support or analytics. Include SDK crash and performance data as described above. |
| App activity → App interactions | The user can open a [TradingView chart](../src/components/TradingViewWidget.tsx). Its [widget FAQ](https://www.tradingview.com/widget-docs/faq/general/) lists the embedding URL, widget type, symbol and IP address. Assess chart requests, coach availability checks and server logs for retained or pseudonymous interactions. Use the actual purposes and retention for each. Short-term retention alone does not qualify as ephemeral processing. |

**Sharing.** A service-provider exception requires processing on the developer’s behalf under its instructions. Check terms for Expo, Neon, email delivery and any other recipients. Even when a transfer qualifies for the sharing exception, the data may still count as collected. Include embedded chart behavior in the review. Apply the user-initiated exception only where the user reasonably expects the specific transfer. Avoid a blanket “No data shared” answer until these checks are complete.

### Local practice and optional sharing

- Practice balances, simulated orders, plans, journals, lesson progress, bookmarks, watchlists, avatars, tutorials, puzzles, challenge reports and learning events stay on-device. The app calculates progress and portfolio statistics locally. These virtual amounts do not represent a user’s financial accounts or purchase history.
- Demo and signed-in learners have separate records. Setup choices can carry over. Anyone using the same demo can see its notes and replay imports. Signing out preserves records. Confirm backup and device transfer exclusions in the Android build. Account deletion clears the chosen account’s records on the confirming installation or browser.
- CSV and JSON studies run on-device. The picker’s temporary copy is deleted after reading. Replay stores normalized candles, symbol, timeframe, time zone, source description and decisions for that learner. Confirm the release build keeps the imported records local.
- Puzzle cards contain simulated scenarios. A learning report can include an exercise count, a first-answer comparison and one correctly answered topic. Preview the text before sharing. Test cancellation and PNG export, and check what remains in device cache. The [invitation link](../src/components/ReferralCard.tsx) opens `pipwise://onboarding` without an account or device identifier.
- Users can share a feedback report with a destination they select. It contains their message, rating, category, app version, platform and language. This is separate from sending private feedback to PipWise while signed in.
- A manual [ChatGPT prompt](../src/lib/chartCoachHandoff.ts) can include the user’s notes, chart observations and up to 60 completed candles. Opening ChatGPT does not attach the prompt or image. Check the preview and any deliberate transfer to another app.
- The first Learn session marker and earned extra exercise stay local to the learner. Old backup files can contain unused season credits. Distinguish them from ad impressions and interactions processed by Google. Check Android advertising ID access in the merged manifest.

### Review before enabling connected AI

The current listing describes local features. If the connected provider configuration changes, update disclosures and the form before enabling the service. Verify that both review screens obtain explicit consent for each request and let users report a reply without attaching the reply, prompt or file.

| Feature | Additional review |
| --- | --- |
| Automatic photo review | Review **Photos**, study notes and provider retention. Check how the selected image is processed. Server memory handling cannot establish the provider’s retention. |
| Optional trade explanation | Confirm that only simulated trade side and outcome category reach the model. Check that journal text, screenshots, amounts and account IDs stay out of model input. |
| Both features | Include account-linked monthly attempts, failed requests, private reports and deletion. Check provider terms, consent, safeguards and [Google’s AI requirements](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en). |

## Content rating and audience

Choose the category for a general educational app in the [IARC questionnaire](https://support.google.com/googleplay/android-developer/answer/9859655?hl=en). IARC calculates the rating. The developer’s audience choice is a separate setting.

| Topic | Proposed answer and verification |
| --- | --- |
| Violence, fear, sexual content, profanity, drugs, alcohol or tobacco | **No** for the authored course and exercises. Check external content in the distributed build. |
| Real-money gambling and simulated casino games | **No.** No wagers, entry payments, cash prizes, slots or card games. Financial practice exercises use virtual balances. |
| Public user content, chat or social interaction | No public in-app feed or chat. Feedback goes to the developer. Check the exact questionnaire wording for invitations and external sharing. |
| Location sharing | **No.** No user location sharing feature. |
| Unrestricted web access | **No.** The app opens specific provider charts and external links. Check navigation on a phone. |
| Digital purchases | **No** for the free release. Check the final package and all active tracks. |

**Audience.** Select **18 and over** only, consistent with the course and in-app disclaimer. Avoid child-directed artwork or copy. Check the [audience settings](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en) and [Google's minor access rules](https://support.google.com/googleplay/android-developer/answer/16302250). The introductory acknowledgement does not verify age.

**Ads.** Select **Yes, my app contains ads** when distributing a build with ads. For the current ads-off production profile, confirm that the final artifact and other distributed versions are ad-free before choosing No. Check the Advertising ID declaration against the signed bundle and SDK usage. Include advertising or marketing and other applicable purposes if the ID is used. Review the [Ads and App access forms](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en) and [Advertising ID guidance](https://support.google.com/googleplay/android-developer/answer/6048248?hl=en).

## Financial features declaration

Complete the [Financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en) for closed testing, open testing and production. Google also requires a response for apps with no financial features. PipWise has a virtual trading simulator and market education. It has no brokerage connection, real portfolio management, money transfer, cryptocurrency wallet, exchange, lending, personalized advice or cash rewards.

Use the following description wherever Play Console requests details.

```text
PipWise teaches adults how markets work through lessons, chart exercises and a practice simulator. All orders are simulated and use virtual funds. Practice uses simulated prices. Replay can also use prices from a file the learner imports. The app cannot accept deposits, hold assets, execute real trades or pay out prizes. Optional provider charts are separate from the simulator. PipWise does not offer personalized investment advice.
```

Check the exact options in the live form. Google lists **Support services → Other** and a separate answer for apps with no financial features. Its published list does not assign an education-only simulator to a specific option. Use the description above to resolve any uncertainty with Play support before certifying. Verify the [account type requirements](https://support.google.com/googleplay/android-developer/answer/10788890?hl=en) if the app is classified as providing [financial products or services](https://support.google.com/googleplay/android-developer/answer/9876821?hl=en). Providers of those services must register as organizations.

## Screenshots and graphics

The [icon](../assets/play-store/store-icon.png) is a 512 × 512 RGBA PNG, 216,321 bytes. The [feature graphic](../assets/play-store/feature-graphic.png) is a 1024 × 500 RGB PNG without alpha. Both meet [Google’s format and dimension requirements](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en). Suggested feature graphic alt text is “PipWise lessons and trading practice with virtual funds and simulated prices beside a candlestick chart.”

Compare the release with the [five build 14 captures](../assets/play-store/screenshots/build-14/). Each is a 1080 × 1920 RGB PNG without alpha, under 210 KB. All five came from the Android app in demo mode. The [November captures](../assets/play-store/screenshots/README.md) show build 8 and are archived.

| Order | Screen and capture | Suggested alt text |
| --- | --- | --- |
| 1 | [Trade](../assets/play-store/screenshots/build-14/01-trade.png) | Simulated EUR/USD candlesticks and a virtual practice balance. |
| 2 | [Review](../assets/play-store/screenshots/build-14/02-review.png) | A practice order for 100 units with collateral, fees and available funds. |
| 3 | [Learn](../assets/play-store/screenshots/build-14/03-lesson.png) | A bookmarked lesson explains why an importer and a traveler need different currencies. |
| 4 | [Fee challenge](../assets/play-store/screenshots/build-14/04-fee-challenge.png) | A simulated price move and three possible results after opening and closing fees. |
| 5 | [Replay](../assets/play-store/screenshots/build-14/05-replay.png) | A paused example chart with controls to record a decision or reveal the next candle. |

## Closed testing and production access

The owner confirmed on 13 December 2026 that PipWise has production access. Keep the following guidance for reference if Play Console requests additional testing.

Check the account type and the app’s **Dashboard → Production** status in Play Console. For [personal developer accounts created after 13 November 2023](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), at least 12 testers must have remained opted into this app’s closed test continuously for the preceding 14 days when applying for production access. Internal testing and direct APK installs do not satisfy this condition. Play reviews the application for production access separately from the release.

Start with the closed testing link and the actual opt-in records in Play Console. A replacement tester needs their own continuous 14 days. Record the build code, Android version, device, problem, fix and retest result privately. Keep tester identities and credentials out of the repository. Use genuine findings when answering the production access questions.

| Test area | Evidence to record |
| --- | --- |
| Setup and access | Fresh install from Play, setup questions, simulator acknowledgement, demo entry, verified email login, Google return, recovery and sign-out. |
| Practice | Price and candle agreement, manual close, entry and exit fees, portfolio result and saved journal. |
| Charts and device support | Touch, rotation, keyboard, large text, TalkBack, full screen and background or restart recovery. |
| Learning and files | Quiz grading, first answers, PW21, replay resume, import cancellation, invalid files and offline study. |
| Privacy | Account separation, private feedback, deletion on both platforms using separate disposable accounts, public URLs and absence of paid features. |
| Update | Install the corrected build through Play, confirm version code, review the pre-launch report and retest fixes with saved demo progress. |

## Owner details supplied

- **Operator** — Natnael Ermias
- **Privacy, support and deletion contact** — `pipswise1@gmail.com`
- **Retention** — Account data remains while the account is active. Deletion requests are completed within 30 days. Feedback is kept for up to 12 months or removed earlier on account deletion. Provider backups and security logs follow separate schedules. See the [release policy](PRIVACY_POLICY_DRAFT.md).
