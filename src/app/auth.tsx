import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppLogo } from "../components/AppLogo";
import { RegistrationFields } from "../components/RegistrationFields";
import { ScreenSystemBars } from "../components/ScreenSystemBars";
import { AccountAccessError, appleAuthEnabled, googleAuthEnabled, signIn, signUp as createAccount, verifyEmail, resendVerification, requestPasswordReset, signInWithGoogle, signInWithApple } from "../lib/neonAuth";
import { useSession } from "../lib/session";
import { money } from "../lib/market";
import { initialWallet, summary } from "../lib/simulator";
import { useWorkspace } from "../lib/workspace";
import { Icon, Label, Sheet } from "../components/design";
import { PrivacySections } from "../components/LegalPage";
import { legalDetails } from "../lib/legal";
import { languages } from "../lib/languages";
import { fonts, ThemeSurface } from "../lib/theme";
import { authRedirectUri } from "../lib/authLinks";
import { withStartupTimeout } from "../lib/startupTasks";
import { normalizeProfileName, profileNameMaxLength } from "../lib/accountProfile";
import { normalizeRegistrationDetails } from "../lib/registrationDetails";
import { stageRegistrationDetails, syncPendingRegistrationDetails } from "../lib/accountDetails";
import { accountErrorMessage, normalizeEmailCode, validAccountEmail, validEmailCode } from "../lib/accountAccess";
import { responsiveLayout } from "../lib/responsiveLayout";

type AccessAction = 'email' | 'demo' | 'google' | 'apple' | 'verify' | 'resend' | 'recovery';

export default function Auth() {
  const { startDemo, beginPasswordRecovery, authConfigured } = useSession();
  const { t, language, wallet, loaded, storageScope } = useWorkspace();
  const demo = loaded && storageScope === 'demo' ? summary(wallet) : null;
  const newWallet = demo && wallet.cash === initialWallet.cash && !wallet.positions.length && !wallet.history.length;
  const demoTitle = newWallet ? t('Practice with $10,000 virtual funds') : t('Resume practice · {amount} virtual balance').replace('{amount}', money(demo?.balance ?? null));
  const { width, height } = useWindowDimensions();
  const compact = responsiveLayout({ width, height }).compactHeight;
  const rtl = languages.find(item => item.code === language)?.rtl ?? false;
  const textDirection = { textAlign: rtl ? "right" as const : "left" as const, writingDirection: rtl ? "rtl" as const : "ltr" as const };
  const rowDirection = rtl ? "row-reverse" as const : "row" as const;
  const [show, setShow] = useState(false);
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"info" | "error">("info");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [signUp, setSignUp] = useState(false);
  const [providersOpen, setProvidersOpen] = useState(false);
  const appleAvailable = appleAuthEnabled && Platform.OS !== 'android';
  const nativeProviders = Platform.OS !== 'web' && (googleAuthEnabled || appleAvailable);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<AccessAction | null>(null);
  const busy = activeAction !== null;
  const actionState = (action: AccessAction) => ({ disabled: busy, busy: activeAction === action });
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [confirmationCode, setConfirmationCode] = useState('');
  const submitting = useRef(false);
  const [focused, setFocused] = useState<"name" | "email" | "password" | null>(null);
  const [countryCode, setCountryCode] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');

  // On success the session listener updates and the guard moves us to the app.
  const run = async (action: AccessAction, fn: () => Promise<void>) => {
    if (submitting.current) return;
    submitting.current = true;
    setMessage("");
    setMessageTone("info");
    setActiveAction(action);
    try {
      await fn();
    } catch (e: unknown) {
      if (action === 'email' && !reset && e instanceof AccountAccessError && e.code === 'EMAIL_NOT_VERIFIED') {
        setReset(false);
        setShow(false);
        setProvidersOpen(false);
        setConfirmationPending(true);
        setMessage(t('Confirm your email to finish signing in. Check your inbox or spam folder for the latest code.'));
      } else {
        setMessageTone("error");
        // Browser/provider diagnostics may contain redirect URLs and account
        // details. An OAuth failure must not start an email-code challenge.
        setMessage(t(action === 'google' || action === 'apple'
          ? 'Browser sign-in could not finish. Try again or use email and password.'
          : accountErrorMessage(e, "Check your connection and try again.")));
      }
    } finally {
      submitting.current = false;
      setActiveAction(null);
    }
  };

  const enterRecoveryCode = () => {
    setPassword("");
    setShow(false);
    setConfirmationPending(false);
    setConfirmationCode("");
    setReset(false);
    setMessage("");
    beginPasswordRecovery({ email: email.trim() });
    router.push('/reset-password');
  };
  const submit = () =>
    run('email', async () => {
      if (confirmationPending) return;
      if (!validAccountEmail(email)) throw new Error("Enter a valid email address.");
      if (!reset && password.length < 8) throw new Error("Use a password of at least 8 characters.");
      if (reset) {
        await withStartupTimeout(requestPasswordReset(email.trim(), { reusePendingCode: true }), "The request took too long. Check your connection and try again.");
        enterRecoveryCode();
      } else if (signUp) {
        const displayName = normalizeProfileName(name);
        const details = normalizeRegistrationDetails({ countryCode, phoneNumber });
        const session = await withStartupTimeout(createAccount(email.trim(), password, displayName), "Creating your account took too long. Check your email for a code before trying to register again.", 25000);
        setShow(false);
        setProvidersOpen(false);
        try {
          await withStartupTimeout(stageRegistrationDetails(email.trim(), details), "Saving your profile took too long.");
          if (session) await withStartupTimeout(syncPendingRegistrationDetails(session), "Saving your profile took too long.");
        } catch {
          throw new Error('Your account was created, but your country and phone details could not be saved yet. Confirm your email, then add them from your profile.');
        } finally {
          setConfirmationPending(!session);
        }
        if (!session) {
          setMessage(t("Check your email for a confirmation code. Check your spam folder before requesting another code."));
        }
      } else {
        await withStartupTimeout(signIn(email.trim(), password), "Sign-in took too long. Check your connection and try again.", 21000);
      }
    });

  const social = (provider: 'google' | 'apple') => run(provider, async () => {
    // The system browser remains open while the user chooses and confirms an
    // account. Only the network steps inside the flow have a timeout.
    setShow(false);
    const signInWithProvider = provider === 'google' ? signInWithGoogle : signInWithApple;
    const result = await signInWithProvider(authRedirectUri());
    if (result === 'cancelled') setMessage(t('Sign-in cancelled. You can try again or use email and password.'));
  });

  const switchMode = useCallback((nextSignUp: boolean) => {
    if (!nextSignUp) {
      setName('');
      setCountryCode('');
      setPhoneNumber('');
    }
    setSignUp(nextSignUp);
    setProvidersOpen(false);
    setShow(false);
    setPassword("");
    setFocused(null);
    setReset(false);
    setMessage("");
    setConfirmationPending(false);
    setConfirmationCode('');
  }, []);
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (submitting.current) return true;
      if (providersOpen) setProvidersOpen(false);
      else if (confirmationPending || signUp || reset) switchMode(false);
      else return false;
      return true;
    });
    return () => back.remove();
  }, [confirmationPending, providersOpen, reset, signUp, switchMode]));
  const verifyConfirmation = () => run('verify', async () => {
    if (!validEmailCode(confirmationCode)) throw new Error('Enter the six-digit code from your email.');
    await withStartupTimeout(verifyEmail(email.trim(), confirmationCode.trim()), 'Confirmation took too long. Check your connection and try again.');
    // Verification already consumed the code. A connection failure during
    // sign-in should leave an editable login form, never a second OTP prompt.
    try {
      await withStartupTimeout(signIn(email.trim(), password), 'Email confirmed. Sign-in took too long. Check your connection and try again.', 21000);
    } finally {
      switchMode(false);
    }
  });
  const resendConfirmation = () => run('resend', async () => {
    await withStartupTimeout(resendVerification(email.trim()), 'The request took too long. Check your connection and try again.');
    setConfirmationCode('');
    setMessage(t('A new code was requested. Check your inbox and spam folder.'));
  });
  const title = t(confirmationPending ? "Confirm your email" : reset ? "Reset password" :
    signUp ? "Create account" : newWallet ? "Practice trading" : "Welcome back");
  const actionLabel = t(reset ? "Reset password" : signUp ? "Create account" : "Sign in");
  const providerHint = t("These options open a secure browser tab. Use email to stay in PipWise.");
  const notice = !!message && (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[styles.message, { backgroundColor: messageTone === "error" ? "#FFF1EE" : "#F0F5E8", flexDirection: rowDirection }]}>
      <Icon name={messageTone === "error" ? "alert-circle-outline" : "information-circle-outline"} size={17} color={messageTone === "error" ? "#A33F32" : "#4B6334"} />
      <Label size={13} color={messageTone === "error" ? "#A33F32" : "#40552B"} style={{ ...textDirection, flex: 1 }}>{message}</Label>
    </View>
  );
  return <ThemeSurface tone="light">
    <SafeAreaView style={styles.screen}>
      <ScreenSystemBars style="dark" backgroundColor={ivory} />
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === "web" ? undefined : "padding"}>
      <ScrollView
        key={confirmationPending ? "verify" : "entry"}
        automaticallyAdjustKeyboardInsets={false}
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        contentContainerStyle={[styles.content, { paddingHorizontal: width < 360 ? 18 : 24 }, compact && { paddingTop: 10, paddingBottom: 16, gap: 14 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.brandRow, { flexDirection: rowDirection }]}>
          <View style={[styles.brand, { flexDirection: rowDirection }]}><AppLogo size={38} decorative /><Label bold size={22} color={ink} style={{ fontFamily: fonts.extraBold, letterSpacing: -0.8 }}>pipwise<Label size={22} color="#63852D">.</Label></Label></View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Privacy policy")} disabled={busy}
            onPress={() => setPrivacyOpen(true)} style={styles.privacy}>
            <Label size={13} bold color="#175C3E" style={{ ...textDirection, textDecorationLine: "underline" }}>{t("Privacy policy")}</Label>
          </Pressable>
        </View>

        <View style={{ gap: 6 }}>
          <View accessibilityRole="header">
            <Label size={compact ? 26 : width < 360 ? 29 : 32} bold color={ink}
              style={{ ...textDirection, fontFamily: fonts.extraBold, letterSpacing: rtl || language === 'am' ? 0 : -1 }}>{title}</Label>
          </View>
          {confirmationPending && <Label size={14} bold color={ink} style={{ writingDirection: "ltr" }}>{email.trim()}</Label>}
          {authConfigured && !confirmationPending && !reset && !signUp && demo &&
            <Label size={14} color={muted} style={textDirection}>{t("Try the demo or sign in with email.")}</Label>}
        </View>

        {demo && !reset && !signUp && !confirmationPending && <Pressable accessibilityRole="button" accessibilityLabel={demoTitle}
          accessibilityHint={t("Continue in demo mode")} accessibilityState={actionState('demo')} disabled={busy}
          onPress={() => run('demo', startDemo)} style={({ pressed }) => [styles.demo, { flexDirection: rowDirection, opacity: busy && activeAction !== 'demo' ? 0.55 : pressed ? 0.75 : 1 }]}>
          <Icon name="wallet-outline" size={21} color={lime} />
          <View style={{ flex: 1, gap: 5 }}>
            <Label bold size={14} color={lime} style={textDirection}>{demoTitle}</Label>
            {!newWallet && <Label size={12} color="#FFFFFF" style={textDirection}>{t('Available cash')} {money(demo.available)} · {t('Reserved')} {money(demo.reserved)}</Label>}
            <Label size={12} color="#F4F3EF" style={textDirection}>{t("No account needed · No withdrawals")}</Label>
          </View>
          {activeAction === 'demo' ? <ActivityIndicator size="small" color={lime} />
            : <Icon name={rtl ? "arrow-back" : "arrow-forward"} size={18} color={lime} />}
        </Pressable>}

        {!authConfigured ? <View style={styles.formCard}>
          {notice}
          <Label size={14} color={ink} style={textDirection}>{t('Account sign-in is unavailable in this build. You can still practice in demo mode.')}</Label>
        </View> : confirmationPending ? <View style={styles.formCard}>
          {notice}
          <View style={styles.field}>
            <Label bold size={13} color={ink} style={textDirection}>{t("Email confirmation code")}</Label>
            <TextInput accessibilityLabel={t("Email confirmation code")} value={confirmationCode}
              onChangeText={value => setConfirmationCode(normalizeEmailCode(value))} autoCapitalize="none" autoCorrect={false}
              autoComplete={Platform.OS === 'android' ? 'email-otp' : 'one-time-code'} keyboardType="number-pad" editable={!busy}
              onSubmitEditing={verifyConfirmation} style={[styles.input, styles.code]} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Verify email")}
            accessibilityState={actionState('verify')} disabled={busy} onPress={verifyConfirmation}
            style={[styles.primary, { flexDirection: rowDirection, opacity: busy && activeAction !== 'verify' ? 0.6 : 1 }]}>
            <Label bold color={ink} style={{ flexShrink: 1 }}>{t("Verify email")}</Label>
            {activeAction === 'verify' && <ActivityIndicator size="small" color={ink} />}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Resend confirmation email")}
            accessibilityState={actionState('resend')} disabled={busy} onPress={resendConfirmation}
            style={[styles.secondary, { flexDirection: rowDirection, opacity: busy && activeAction !== 'resend' ? 0.5 : 1 }]}>
            <Label bold size={13} color={ink} style={{ flexShrink: 1 }}>{t("Resend confirmation email")}</Label>
            {activeAction === 'resend' && <ActivityIndicator size="small" color={ink} />}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Back to sign in")} disabled={busy}
            onPress={() => switchMode(false)} style={[styles.back, { flexDirection: rowDirection }]}>
            <Icon name={rtl ? "arrow-forward" : "arrow-back"} size={17} color={ink} />
            <Label size={13} bold color={ink} style={{ flexShrink: 1 }}>{t("Back to sign in")}</Label>
          </Pressable>
        </View> : <View style={styles.formCard}>
          {reset ? <Pressable accessibilityRole="button" accessibilityLabel={t("Back")} disabled={busy} onPress={() => { setReset(false); setMessage(""); }} style={({ pressed }) => [styles.back, { alignSelf: rtl ? "flex-end" : "flex-start", flexDirection: rowDirection, opacity: pressed ? 0.6 : 1 }]}><Icon name={rtl ? "arrow-forward" : "arrow-back"} size={17} color={ink} /><Label size={12} bold color={ink}>{t("Back")}</Label></Pressable> : <View accessibilityRole="tablist" style={[styles.tabs, { flexDirection: rowDirection }]}>
            {[false, true].map(mode => <Pressable key={String(mode)} accessibilityRole="tab" accessibilityLabel={t(mode ? "Create account" : "Sign in")} accessibilityState={{ selected: signUp === mode, disabled: busy }} disabled={busy} onPress={() => { if (signUp !== mode) switchMode(mode); }} style={({ pressed }) => [styles.tab, signUp === mode && styles.tabSelected, { opacity: pressed ? 0.7 : 1 }]}><Label bold size={12} color={signUp === mode ? "#F4F3EF" : muted} style={{ textAlign: "center" }}>{t(mode ? "Create account" : "Sign in")}</Label></Pressable>)}
          </View>}

          {signUp && !reset && <Label size={13} color={ink} style={textDirection}>{t("We use your name and email for account access. Your country and optional phone number are saved privately in your profile.")}</Label>}

          {signUp && !reset && <View style={styles.field}>
            <Label size={13} bold color={ink} style={textDirection}>{t("Full name")}</Label>
            <View style={[styles.inputShell, { borderColor: focused === "name" ? "#8DA645" : border, flexDirection: rowDirection }]}>
              <Icon name="person-outline" size={18} color={muted} />
              <TextInput
                style={[styles.input, textDirection]}
                accessibilityLabel={t("Full name")}
                placeholder={t("Your name")}
                placeholderTextColor="#70776D"
                autoCapitalize="words"
                autoCorrect={false}
                autoComplete="name"
                maxLength={profileNameMaxLength}
                selectionColor="#8DA645"
                editable={!busy}
                value={name}
                onChangeText={setName}
                onFocus={() => setFocused("name")}
                onBlur={() => setFocused(null)}
              />
            </View>
            <Label size={10} color={muted} style={textDirection}>{t("This name appears on your profile.")}</Label>
          </View>}

          {signUp && !reset && <RegistrationFields countryCode={countryCode} phoneNumber={phoneNumber} onCountryChange={setCountryCode} onPhoneChange={setPhoneNumber} disabled={busy} />}
          <View style={styles.field}>
            <Label size={13} bold color={ink} style={textDirection}>{t("Email address")}</Label>
            <View style={[styles.inputShell, { borderColor: focused === "email" ? "#8DA645" : border, flexDirection: rowDirection }]}>
              <Icon name="mail-outline" size={18} color={muted} />
              <TextInput
                style={styles.input}
                accessibilityLabel={t("Email address")}
                placeholder="you@example.com"
                placeholderTextColor="#70776D"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                selectionColor="#8DA645"
                editable={!busy}
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocused("email")}
                onBlur={() => setFocused(null)}
                onSubmitEditing={reset ? submit : undefined}
              />
            </View>
          </View>

          {!reset && <View style={styles.field}>
            <View style={[styles.fieldHeading, { flexDirection: rowDirection }]}>
              <Label size={13} bold color={ink} style={textDirection}>{t("Password")}</Label>
              {!signUp && <Pressable accessibilityRole="button" accessibilityLabel={t("Forgot password?")} disabled={busy} onPress={() => { switchMode(false); setReset(true); }} style={({ pressed }) => [styles.forgot, { opacity: pressed ? 0.6 : 1 }]}><Label size={12} bold color="#175C3E">{t("Forgot password?")}</Label></Pressable>}
            </View>
            <View style={[styles.inputShell, { borderColor: focused === "password" ? "#8DA645" : border, flexDirection: rowDirection }]}>
              <Icon name="lock-closed-outline" size={18} color={muted} />
              <TextInput
                accessibilityLabel={t("Password")}
                style={styles.input}
                placeholder={t("Password")}
                placeholderTextColor="#70776D"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={signUp ? "new-password" : "current-password"}
                secureTextEntry={!show}
                selectionColor="#8DA645"
                editable={!busy}
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocused("password")}
                onBlur={() => setFocused(null)}
                onSubmitEditing={submit}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={t(show ? "Hide password" : "Show password")} disabled={busy} onPress={() => setShow(!show)} style={({ pressed }) => [styles.visibility, { opacity: pressed ? 0.6 : 1 }]}><Icon name={show ? "eye-off-outline" : "eye-outline"} size={19} color={muted} /></Pressable>
            </View>
          </View>}

          {notice}
          <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} accessibilityState={actionState('email')}
            disabled={busy} onPress={submit} style={({ pressed }) => [styles.primary, { flexDirection: rowDirection, opacity: busy && activeAction !== 'email' ? 0.6 : pressed ? 0.75 : 1 }]}>
            <Label bold size={15} color={ink} style={{ flexShrink: 1 }}>{actionLabel}</Label>
            {activeAction === 'email' ? <ActivityIndicator size="small" color={ink} /> : <Icon name={rtl ? "arrow-back" : "arrow-forward"} size={18} color={ink} />}
          </Pressable>
          {reset && <Pressable accessibilityRole="button" accessibilityLabel={t("I have a recovery code")} accessibilityState={actionState('recovery')}
            disabled={busy} onPress={() => run('recovery', async () => enterRecoveryCode())} style={styles.secondary}>
            <Label bold size={13} color={ink}>{t("I have a recovery code")}</Label>
          </Pressable>}
          {!reset && nativeProviders && (
            <Pressable accessibilityRole="button" accessibilityLabel={t("Other sign-in options")}
              accessibilityState={{ disabled: busy, expanded: providersOpen }} disabled={busy}
              onPress={() => setProvidersOpen(open => !open)} style={[styles.options, { flexDirection: rowDirection }]}>
              <Label bold size={13} color={ink} style={{ flexShrink: 1 }}>{t("Other sign-in options")}</Label>
              <Icon name={providersOpen ? "chevron-up" : "chevron-down"} size={17} color={ink} />
            </Pressable>
          )}
          {!reset && (!nativeProviders || providersOpen) && <>
            {nativeProviders && <Label size={13} color={muted} style={textDirection}>{providerHint}</Label>}
            {googleAuthEnabled && <Pressable accessibilityRole="button" accessibilityLabel={t("Continue with Google")}
              accessibilityHint={nativeProviders ? providerHint : undefined} accessibilityState={actionState('google')}
              disabled={busy} onPress={() => social('google')} style={({ pressed }) => [styles.secondary, { flexDirection: rowDirection, opacity: busy && activeAction !== 'google' ? 0.5 : pressed ? 0.6 : 1 }]}>
              {activeAction === 'google' ? <ActivityIndicator size="small" color={ink} /> : <Icon name="logo-google" size={17} color={ink} />}
              <Label bold size={13} color={ink} style={{ textAlign: "center", flexShrink: 1 }}>{t("Continue with Google")}</Label>
            </Pressable>}
            {appleAvailable && <Pressable accessibilityRole="button" accessibilityLabel={t("Continue with Apple")}
              accessibilityHint={nativeProviders ? providerHint : undefined} accessibilityState={actionState('apple')}
              disabled={busy} onPress={() => social('apple')} style={({ pressed }) => [styles.secondary, styles.apple, { flexDirection: rowDirection, opacity: busy && activeAction !== 'apple' ? 0.5 : pressed ? 0.6 : 1 }]}>
              {activeAction === 'apple' ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Icon name="logo-apple" size={18} color="#FFFFFF" />}
              <Label bold size={13} color="#FFFFFF" style={{ textAlign: "center", flexShrink: 1 }}>{t("Continue with Apple")}</Label>
            </Pressable>}
          </>}
        </View>}

        <View style={[styles.disclaimer, { flexDirection: rowDirection }]}><Icon name="shield-checkmark-outline" size={14} color={muted} /><Label size={11} color={muted} style={{ ...textDirection, flexShrink: 1 }}>{t("Educational app · No real-money trading.")}</Label></View>
      </ScrollView>
      </KeyboardAvoidingView>
      {privacyOpen && <Sheet visible title={t("Privacy policy")} onClose={() => setPrivacyOpen(false)}>
        <Label muted>{t("Effective")} {legalDetails.effectiveDate}</Label>
        <PrivacySections />
      </Sheet>}
    </SafeAreaView>
  </ThemeSurface>;
}

const ink = "#0D1011";
const lime = "#C8F169";
const ivory = "#F4F3EF";
const muted = "#575E54";
const border = "#E2E4DC";
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ivory },
  keyboard: { flex: 1 },
  content: { width: "100%", maxWidth: 480, alignSelf: "center", paddingTop: 19, paddingBottom: 28, gap: 23 },
  brandRow: { alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", columnGap: 12 },
  brand: { alignItems: "center", gap: 9 },
  formCard: { backgroundColor: "#FFFFFF", borderRadius: 24, borderWidth: 1, borderColor: "#E7E7E0", padding: 18, gap: 17 },
  tabs: { borderRadius: 15, padding: 4, backgroundColor: ivory, alignItems: "center", marginBottom: 1 },
  tab: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 7, paddingVertical: 8 },
  tabSelected: { backgroundColor: ink },
  back: { alignItems: "center", alignSelf: "flex-start", minHeight: 48, gap: 8, marginTop: -8, marginBottom: -8 },
  field: { gap: 8 },
  privacy: { minHeight: 48, justifyContent: "center", flexShrink: 1 },
  fieldHeading: { flexWrap: "wrap", minHeight: 25, alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: -10 },
  forgot: { flexShrink: 1, minHeight: 48, justifyContent: "center", marginVertical: -8 },
  inputShell: { minHeight: 54, borderWidth: 1, borderRadius: 14, backgroundColor: "#FBFBF8", alignItems: "center", paddingLeft: 13, paddingRight: 9, gap: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 52, paddingVertical: 12, color: ink, fontFamily: fonts.medium, fontSize: 14, writingDirection: "ltr", textAlign: "left" },
  visibility: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", marginRight: -6 },
  message: { padding: 12, borderRadius: 12, gap: 8, alignItems: "flex-start" },
  primary: { minHeight: 55, borderRadius: 15, backgroundColor: lime, paddingHorizontal: 20, paddingVertical: 12, gap: 10, justifyContent: "space-between", alignItems: "center", marginTop: 2 },
  code: { flex: 0, borderWidth: 1, borderColor: border, borderRadius: 14, paddingHorizontal: 14, backgroundColor: "#FBFBF8", fontSize: 20, textAlign: "center" },
  options: { minHeight: 48, gap: 8, alignItems: "center", justifyContent: "center", marginVertical: -6 },
  secondary: { minHeight: 51, borderRadius: 15, borderWidth: 1, borderColor: border, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 10, marginTop: -5 },
  apple: { backgroundColor: ink, borderColor: ink },
  demo: { minHeight: 66, borderRadius: 18, backgroundColor: ink, alignItems: 'center', padding: 16, gap: 12 },
  disclaimer: { alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 2 },
});
