# Google sign-in on Android

## Shipping path for 1.1

Email, confirmation codes and password recovery run inside PipWise. Google appears only when enabled under **Other sign-in options**. The [Expo SDK 58 browser session](https://docs.expo.dev/versions/v58.0.0/sdk/webbrowser/) requests an Android Custom Tab with `createTask: false`. The installed browser controls the final presentation. No WebView handles Google credentials.

Keep the current Managed Better Auth provider and the [existing setup](BETA_TESTING.md#3-configure-google-and-apple-sign-in). Check that the owner’s web OAuth client redirects to `<NEON_AUTH_BASE_URL>/callback/google`, its secret stays in Neon, and the exact HTTPS origin of `/native-auth.html` is trusted. The relay returns to `pipwise://auth-callback`. The app checks the saved attempt and exchanges the single-use verifier before publishing a verified session. See [Neon OAuth setup](https://neon.com/docs/auth/guides/setup-oauth).

## Before adopting the Android account picker

1. Confirm project access and consent branding. Register Android OAuth clients for `io.pipwise.app` and each actual signing certificate SHA-1, including the preview APK and the Play **app signing** certificate. A Play upload key may differ. Retain the server’s Web client ID as the token audience. No private keys or client secrets belong in mobile settings. [Expo’s integration guide](https://docs.expo.dev/guides/google-authentication/) explains the certificate and development build requirements.
2. Prove the exchange on an isolated test branch first. The [Android Credential Manager flow](https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation) returns a Google ID token. Neon's linked OAuth guide documents the browser flow. It does not establish that this installation accepts a native ID token and issues the required Neon cookie. Confirm a supported exchange with Neon before adding a native module. A Google ID token alone cannot authorize PipWise API calls, which require the same verified Neon user ID, active session proof and JWT.
3. Require server-side [token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) including signature, issuer, audience, expiration and a single-use nonce. Preserve Google's stable subject binding and existing Neon account links. Never create or merge a wallet by email match alone. Verify that browser and native login resolve to the exact same learner and deletion reauthentication still works.
4. If supported, evaluate an SDK 58 compatible Credential Manager plugin in a fresh signed development build. Keep the browser fallback for unavailable devices and already-installed versions. Test a device with no eligible account, multiple accounts, Android Back, rejected consent, expired response, offline retry, app restart, sign-out, and account switching on both a preview APK and a Play-signed test install. Cancellation must leave the original session intact.

No provider settings, credentials, backend routes or native dependencies were changed. Native token exchange, Google Cloud configuration, and signed-device results remain unverified.
