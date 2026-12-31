import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { AppButton, AppInput, Label } from '../components/design';
import { LegalPage, LegalSection, LegalText } from '../components/LegalPage';
import { requestAccountDeletion } from '../lib/accountDeletion';
import { completeAuthCallback } from '../lib/authLinks';
import { AccountAccessError, googleAuthEnabled, requestPasswordReset, resendVerification, resetPassword, signIn, signInWithGoogle, verifyEmail } from '../lib/neonAuth';
import { useSession } from '../lib/session';
import { withStartupTimeout } from '../lib/startupTasks';
import { legalDetails } from '../lib/legal';

const phoneRemovalSubject = 'PipWise phone number removal';
const phoneRemovalBody = 'Please remove only the optional phone number from my PipWise profile. Keep my account active.';
const phoneRemovalLink = `mailto:${legalDetails.contactEmail}?subject=${encodeURIComponent(phoneRemovalSubject)}&body=${encodeURIComponent(phoneRemovalBody)}`;

export default function DeleteAccount() {
  const { ready, session, authConfigured, initializationError, retryInitialization, finishAccountDeletion, signOut } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [confirmationEntry, setConfirmationEntry] = useState<{ accountId?: string; value: string }>({ value: '' });
  const [verification, setVerification] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [reauthentication, setReauthentication] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [deleted, setDeleted] = useState(false);
  const [localCleared, setLocalCleared] = useState(false);
  const submitting = useRef(false);
  const deletedAccountId = useRef<string | undefined>(undefined);
  const confirmation = confirmationEntry.accountId === session?.user.id ? confirmationEntry.value : '';
  const setConfirmation = (value: string) => setConfirmationEntry({ accountId: session?.user.id, value });

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined'
      || !new URLSearchParams(window.location.search).has('neon_auth_session_verifier')) return;
    let active = true;
    void completeAuthCallback(window.location.href).then(() => {
      if (active) router.replace('/delete-account');
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Google sign-in could not finish. Please try again.');
    });
    return () => { active = false; };
  }, []);

  const run = async (task: () => Promise<void>) => {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setMessage(''); setError('');
    try { await task(); }
    catch (cause) {
      if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'DELETED_ACCOUNT_CHANGED') {
        setDeleted(false); setLocalCleared(false); deletedAccountId.current = undefined;
        setMessage('Your previous account was deleted. Your current account and local data have been preserved.');
        return;
      }
      if (cause instanceof AccountAccessError && cause.code === 'EMAIL_NOT_VERIFIED') {
        setVerification(true);
        setRecovery(false);
        setCode('');
        setMessage('Check your inbox and spam folder for the latest email verification code, or request a new one.');
        return;
      }
      if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'REAUTHENTICATION_REQUIRED') {
        setReauthentication(true); setConfirmation(''); setEmail(session?.user.email || '');
      }
      setError(cause instanceof Error ? cause.message : 'The request failed. Please try again.');
    } finally { submitting.current = false; setBusy(false); }
  };
  const address = () => {
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Enter the email address for your PipWise account.');
    return value;
  };
  const login = () => run(async () => {
    if (password.length < 8) throw new Error('Enter your account password.');
    await withStartupTimeout(signIn(address(), password), 'Sign-in took too long. Please try again.', 21000);
    setPassword(''); setCode(''); setVerification(false); setRecovery(false); setReauthentication(false);
  });
  const google = () => run(async () => {
    const callback = Platform.OS === 'web' && typeof window !== 'undefined'
      ? `${window.location.origin}/delete-account` : '/delete-account';
    await signInWithGoogle(callback);
  });
  const requestRecovery = () => run(async () => {
    await withStartupTimeout(requestPasswordReset(address(), { reusePendingCode: true }), 'The recovery request took too long. Please try again.');
    setRecovery(true); setVerification(false); setPassword(''); setCode('');
    setMessage('If the account can use password recovery, check its inbox and spam folder for the latest code. Enter the code and a new password below.');
  });
  const recover = () => run(async () => {
    if (!code.trim()) throw new Error('Enter the recovery code from your email.');
    if (password.length < 8) throw new Error('Choose a new password of at least 8 characters.');
    await withStartupTimeout(resetPassword(code.trim(), password, address()), 'Password reset took too long. Please try again.');
    setCode(''); setRecovery(false);
    setMessage('Your password was updated. If sign-in fails, try signing in with your new password.');
    await withStartupTimeout(signIn(address(), password), 'Sign-in took too long. Please try again.', 21000);
    setPassword(''); setReauthentication(false); setMessage('');
  });
  const confirmEmail = () => run(async () => {
    if (!code.trim()) throw new Error('Enter the verification code from your email.');
    await withStartupTimeout(verifyEmail(address(), code.trim()), 'Verification took too long. Please try again.');
    setVerification(false); setCode('');
    setMessage('Your email is verified. Sign in to review and delete the account.');
  });
  const clearLocal = async () => {
    await finishAccountDeletion(deletedAccountId.current);
    setLocalCleared(true);
  };
  const remove = () => run(async () => {
    if (!session) throw new Error('Sign in to verify ownership before deleting your account.');
    if (confirmation !== 'DELETE') throw new Error('Type DELETE exactly to confirm permanent deletion.');
    await requestAccountDeletion(session.user.id);
    deletedAccountId.current = session.user.id;
    setDeleted(true); setConfirmation('');
    try { await clearLocal(); }
    catch (cause) {
      if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'DELETED_ACCOUNT_CHANGED') {
        setDeleted(false); setMessage('Your previous account was deleted. Your current account and local data have been preserved.');
        return;
      }
      throw new Error('Your account was deleted. Clearing saved data in this browser or device did not finish. Use the button below to retry.');
    }
  });

  return <LegalPage title="Delete your PipWise account" subtitle="You can remove just your phone number or delete your entire account. Both options are available without reinstalling PipWise.">
    {!deleted && <LegalSection title="Remove your phone number and keep your account">
      <LegalText>This removes only the optional contact phone number from your active profile. You keep your account, name, email, country or region, and all other account data. Your practice records stay on your device.</LegalText>
      <LegalText>Sign in to PipWise and open Profile. Next to Account information, tap Edit. Clear the Phone number (optional) field, leave your country or region selected, then tap Save profile. Check that Phone number now shows “Not added”.</LegalText>
      <LegalText>Without the app, email {legalDetails.contactEmail} from your account email address with the subject “{phoneRemovalSubject}”. Ask us to remove only your phone number and keep your account active. Leave out your phone number, password and verification codes.</LegalText>
      <LegalText>Service providers may keep backups and security logs until their retention periods expire, as described in the privacy policy. To keep your account, skip the account deletion form below.</LegalText>
      <AppButton label="Email a phone removal request" variant="secondary" disabled={busy} onPress={() => { void run(() => Linking.openURL(phoneRemovalLink)); }} />
    </LegalSection>}
    <LegalSection title="Permanently delete your entire account">
      <LegalText>Use the form below only if you want to close your account. Sign in to verify ownership, review the account shown and confirm permanent deletion.</LegalText>
      <LegalText>Your authentication account and sessions, saved account name, email, country and phone, private feedback, optional progress backup, and account-linked AI review usage are permanently deleted from the active service.</LegalText>
      <LegalText>Deletion also clears this account’s local practice records in the current app or browser. Demo records and other accounts stay separate. To remove practice records on another device, clear PipWise storage on that device. Files you shared elsewhere remain under your control.</LegalText>
      <LegalText>Backup and provider security-log retention is described in the privacy policy. This page never asks for payment information or a new account.</LegalText>
      <LegalText>If you cannot sign in, email {legalDetails.contactEmail} from your account email address with the subject “PipWise account deletion”. We verify ownership and complete account-data deletion within 30 days. Feedback is kept for up to 12 months unless your account is deleted sooner.</LegalText>
      <AppButton label="Email a deletion request" variant="secondary" onPress={() => { void run(async () => { await Linking.openURL(`mailto:${legalDetails.contactEmail}?subject=PipWise%20account%20deletion`); }); }} />
    </LegalSection>
    {deleted ? <LegalSection title="Account deleted">
      <LegalText>Your PipWise account and associated active service data have been deleted.</LegalText>
      <LegalText>{localCleared ? 'This account’s practice records have been cleared from this app or browser.' : 'Finish clearing this account’s saved information below.'}</LegalText>
      {!localCleared && <AppButton label="Finish clearing this device" busy={busy} onPress={() => { void run(clearLocal); }} />}
      <AppButton label="Return to onboarding" variant="secondary" disabled={busy || !localCleared} onPress={() => router.replace('/onboarding')} />
    </LegalSection> : <LegalSection title={session ? 'Confirm your account' : 'Verify account ownership'}>
      {!ready && <LegalText>Restoring account access… You can read the instructions while this finishes.</LegalText>}
      {!!initializationError && <><View accessibilityRole="alert"><Label color="#A33F32">{initializationError}</Label></View><AppButton label="Retry restoring account" variant="secondary" disabled={busy} onPress={retryInitialization} /></>}
      {ready && !authConfigured && <LegalText>Account access is temporarily unavailable. Please try this page again after the service connection is restored.</LegalText>}
      {ready && authConfigured && (!session || reauthentication) && <>
        {reauthentication && <LegalText>For your security, sign in again before deleting this account.</LegalText>}
        <AppInput label="Account email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!busy} />
        <AppInput label={recovery ? 'New password' : 'Account password'} value={password} onChangeText={setPassword} secureTextEntry autoComplete={recovery ? 'new-password' : 'current-password'} editable={!busy} />
        {(verification || recovery) && <AppInput label={recovery ? 'Recovery code' : 'Verification code'} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} />}
        {recovery || verification ? <>
          {recovery
            ? <AppButton label="Reset password and sign in" busy={busy} onPress={() => { void recover(); }} />
            : <AppButton label="Verify email" busy={busy} onPress={() => { void confirmEmail(); }} />}
          {verification && <AppButton label="Resend verification code" variant="ghost" disabled={busy} onPress={() => { void run(async () => { await resendVerification(address()); setMessage('Check your email for the verification code.'); }); }} />}
          <AppButton label="Back to sign in" variant="ghost" disabled={busy} onPress={() => {
            setRecovery(false); setVerification(false); setPassword(''); setCode(''); setMessage(''); setError('');
          }} />
        </> : <>
          <AppButton label="Sign in to manage deletion" busy={busy} onPress={() => { void login(); }} />
          {googleAuthEnabled && <AppButton label="Continue with Google" variant="secondary" disabled={busy} onPress={() => { void google(); }} />}
          <AppButton label="Send password recovery code" variant="ghost" disabled={busy} onPress={() => { void requestRecovery(); }} />
        </>}
      </>}
      {!!session && !reauthentication && <>
        <LegalText>Signed in as {session.user.email || session.user.name || 'your PipWise account'}. Review this identity before continuing.</LegalText>
        <AppInput label="Type DELETE to confirm" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} editable={!busy} />
        <LegalText>All account data will be permanently deleted. This action cannot be undone.</LegalText>
        <AppButton label="Permanently delete account" variant="danger" disabled={busy || confirmation !== 'DELETE'} busy={busy} onPress={() => { void remove(); }} />
        <AppButton label="Sign out to use another account" variant="ghost" disabled={busy} onPress={() => { void run(signOut); }} />
      </>}
    </LegalSection>}
    {!!message && <View accessibilityRole="status"><Label color="#1B427B">{message}</Label></View>}
    {!!error && <View accessibilityRole="alert"><Label color="#A33F32">{error}</Label></View>}
  </LegalPage>;
}
