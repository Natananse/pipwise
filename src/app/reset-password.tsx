import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { AuthFlowScreen } from '../components/AuthFlowScreen';
import { AppButton, AppInput, Label } from '../components/design';
import { useSession } from '../lib/session';
import { useWorkspace } from '../lib/workspace';
import { accountErrorMessage, normalizeEmailCode, validAccountEmail, validEmailCode } from '../lib/accountAccess';
import { requestPasswordReset, resetPassword } from '../lib/neonAuth';
import { withStartupTimeout } from '../lib/startupTasks';

export default function ResetPassword() {
  const { email: linkedEmail, token: linkedToken } = useLocalSearchParams<{ email?: string; token?: string }>();
  const { ready, beginPasswordRecovery, takePasswordRecovery, clearPasswordRecovery } = useSession();
  const { t } = useWorkspace();
  const [show, setShow] = useState(false);
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<'save' | 'resend' | null>(null);
  const busy = action !== null;
  const [saved, setSaved] = useState(false);
  const submitting = useRef(false);
  useEffect(() => {
    // Older inbound links may contain parameters. Replace the URL before
    // showing the form and keep the handoff across a cold workspace remount.
    if (linkedEmail !== undefined || linkedToken !== undefined) {
      if (typeof linkedToken === 'string' && linkedToken) beginPasswordRecovery({ token: linkedToken });
      else if (typeof linkedEmail === 'string') beginPasswordRecovery({ email: linkedEmail });
      else clearPasswordRecovery();
      router.replace('/reset-password');
      return;
    }
    if (!ready) return;
    const pending = takePasswordRecovery();
    if (pending) {
      // SessionProvider consumes a one-use ref. Reading it during render could
      // discard the credential if React abandons that render before commit.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- This value comes from the session ref after mount.
      setToken('token' in pending ? pending.token : '');
      setEmail('email' in pending ? pending.email : '');
    }
  }, [beginPasswordRecovery, clearPasswordRecovery, linkedEmail, linkedToken, ready, takePasswordRecovery]);
  const leave = useCallback(() => {
    clearPasswordRecovery();
    router.dismissTo('/auth');
  }, [clearPasswordRecovery]);
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!submitting.current) leave();
      return true;
    });
    return () => back.remove();
  }, [leave]));
  const save = async () => {
    if (submitting.current) return;
    setError(''); setNotice('');
    if (!token && !validAccountEmail(email)) { setError('Enter your account email address.'); return; }
    if (!token && !validEmailCode(code)) { setError('Enter the six-digit code from your email.'); return; }
    if (password.length < 8) { setError('Use a password of at least 8 characters.'); return; }
    if (password !== confirmation) { setError('Your passwords do not match.'); return; }
    submitting.current = true; setAction('save');
    try {
      await withStartupTimeout(resetPassword(token || code.trim(), password, token ? undefined : email.trim()), 'Updating your password took too long. Check your connection and try again.');
      clearPasswordRecovery(); setSaved(true); setToken(''); setEmail(''); setPassword(''); setConfirmation(''); setCode('');
    } catch (cause) { setError(accountErrorMessage(cause, 'Your password could not be updated. Please try again.')); }
    finally { submitting.current = false; setAction(null); }
  };
  const resend = async () => {
    if (submitting.current) return;
    setError(''); setNotice('');
    if (!validAccountEmail(email)) { setError('Enter your account email address.'); return; }
    submitting.current = true; setAction('resend');
    try {
      await withStartupTimeout(requestPasswordReset(email.trim()), 'The request took too long. Check your connection and try again.');
      setCode('');
      setNotice('If an account exists, a new recovery code has been requested. Check your inbox and spam folder.');
    } catch (cause) { setError(accountErrorMessage(cause, 'The recovery code could not be requested. Please try again.')); }
    finally { submitting.current = false; setAction(null); }
  };
  const title = saved ? 'Password updated' : 'Choose a new password';
  const detail = saved ? 'Use your new password the next time you sign in.' : token
    ? 'Create a password you have not used for this account before.'
    : 'Check your email for a recovery code. Enter it here and choose a new password.';
  return <AuthFlowScreen title={t(title)} detail={t(detail)} icon="key-outline">
    {saved ? <AppButton label={t('Back to sign in')} onPress={leave} /> : <>
      {!token && <>
        <AppInput label={t('Account email')} value={email}
          onChangeText={value => { setEmail(value); setCode(''); setNotice(''); setError(''); }}
          autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!busy} />
        <AppInput label={t('Recovery code')} value={code} onChangeText={value => setCode(normalizeEmailCode(value))}
          autoCapitalize="none" autoCorrect={false} autoComplete={Platform.OS === 'android' ? 'email-otp' : 'one-time-code'}
          keyboardType="number-pad" editable={!busy} />
      </>}
      <AppInput label={t('New password')} value={password} onChangeText={setPassword} secureTextEntry={!show}
        autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!busy} />
      <AppInput label={t('Confirm new password')} value={confirmation} onChangeText={setConfirmation} secureTextEntry={!show}
        autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!busy} onSubmitEditing={() => { void save(); }} />
      <AppButton label={t(show ? 'Hide password' : 'Show password')} icon={show ? 'eye-off-outline' : 'eye-outline'}
        onPress={() => setShow(!show)} variant="ghost" disabled={busy} />
      {!!error && <View accessibilityRole="alert" accessibilityLiveRegion="polite"><Label color="#A33F32">{t(error)}</Label></View>}
      {!!notice && <View accessibilityRole="alert" accessibilityLiveRegion="polite"><Label color="#4B6334">{t(notice)}</Label></View>}
      <AppButton label={t('Save new password')} onPress={() => { void save(); }} busy={action === 'save'} disabled={busy} />
      {!token && <AppButton label={t('Request another code')} onPress={() => { void resend(); }} variant="secondary" busy={action === 'resend'} disabled={busy} />}
      <AppButton label={t('Back to sign in')} onPress={leave} variant="secondary" disabled={busy} />
    </>}
  </AuthFlowScreen>;
}
