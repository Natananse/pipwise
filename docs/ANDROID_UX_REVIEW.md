# PipWise 1.1 Android review

Use a new **preview APK** built from the review branch with test ads. Keep the production install and real learner data safe by using a separate test device or profile. For upgrade tests, use a compatible package and signing key. **Do not uninstall or clear storage** between versions. Use [the release checklist](REWARDED_RELEASE.md) for ad consent, store declarations and production setup.

## First session

1. Try a fresh install in English and Amharic. Pick **Learn financial markets**, accept the disclaimer and start the demo. Check that the demo stays inside PipWise. Let the phone sit for five seconds. All five tabs should remain visible.
2. Use the suggested action to open Learn. Return to Trade and tap Skip. Restart the app and check that the suggestion remains dismissed. On another fresh profile, choose **Practice trading** as a beginner and try the guided trade. Confirm the tutorial does not change the main virtual balance.
3. Ask a first-time tester to find lesson 1, select gold and return to the chart without coaching. Record where they pause or need help. Repeat with larger text on a compact phone.

## Sign-in and recovery

- Use a test account to create an account, enter the code, resend it, try an invalid code and recover the password. The confirmation view should show one code field and the email address. Opening a different form must clear the old password.
- Expand **Other sign-in options**. Expanding the menu should stay inside PipWise. Where Google is enabled, the browser notice must appear before the provider button. Try Android Back, cancellation and successful return through the browser tab. Check for a single session and no stranded browser screen in Recents.
- Upgrade an existing install. Check that an explicitly saved immersive mode choice still works from Settings.

## Chart and order

- From Trade, tap the pair name. Search for `XAUUSD` and choose gold. Confirm the keyboard does not scroll the underlying page to the order form. Reopen search and check that the filter cleared.
- In portrait, scroll vertically on the chart with one finger, then pinch with two. Try starting the pinch with a slight vertical swipe. Zoom out to the history limit, check the limit message and zoom back in. Verify sideways panning, **Move**, **Done**, **Latest** and **Reset**. Latest should preserve zoom. Reset should restore the opening view.
- Interrupt a pinch by switching apps. Return and check scrolling again. Rotate the phone, enter full screen and press Android Back. The chosen pair, timeframe and an unsubmitted order draft should survive.
- Enter a practice target. The form should explain that targets are reminders and closing is manual. Review the order, edit it and verify that no trade is placed until confirmation.

## Lessons and ads

- Upgrade a test learner who already reached lesson 11. Open the lesson library as soon as possible. Practice should wait for saved progress, then allow access to the previously unlocked season without a new ad.
- With a fresh learner, finish lesson 10. Decline the offer, reopen it and watch one test video. Restart and confirm one credit. Complete the second video separately. Confirm the next season is accessible.
- Test a lost connection, a skipped video, a cancelled consent flow and retry. No duplicate credit or overlapping forms should appear. Confirm previously available lessons remain usable.

Record the build, phone, Android version, language and result for each check. Use test accounts and omit personal details, credentials and codes from any recording.
