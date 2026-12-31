import { useTheme } from '../lib/theme';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AppButton, AppInput, Icon, Label, Sheet } from '../components/design';
import { showAdPrivacyOptions, supportsLearningAds } from '../ads/learningAds';
import { BuildIdentity } from '../components/BuildIdentity';
import { LanguageSelector } from '../components/LanguageSelector';
import { ReferenceCard, ReferenceScreen, useReferenceColors } from '../components/reference';
import { languageInfo } from '../lib/languages';
import { onboardingText } from '../lib/onboarding';
import { useSession } from '../lib/session';
import { useWorkspace } from '../lib/workspace';
import { AccountDeletionError, requestAccountDeletion } from '../lib/accountDeletion';
import { googleAuthEnabled, nativeAuthReturnPath, signIn, signInWithGoogle } from '../lib/neonAuth';
import { useUiPreferences } from '../lib/uiPreferences';
import { retryOrientation, useOrientationStatus } from '../components/OrientationCoordinator';

export default function Settings() {
  const c = useReferenceColors();
  const { language, update, preferences, practiceReminder } = useWorkspace();
  const t = (text: string) => onboardingText(language, text);
  const rtl = languageInfo(language).rtl;
  const direction = rtl ? 'row-reverse' as const : 'row' as const;
  const { signOut, leaveDemo, session, demo, finishAccountDeletion } = useSession();
  const display = useUiPreferences();
  const { mode, setMode } = useTheme();
  const amharic = language === 'am';
  const orientation = useOrientationStatus();
  const [dialog, setDialog] = useState<'logout' | 'delete' | 'privacy' | 'language' | null>(null);
  const pending = useRef(false);
  const adPending = useRef(false);
  const [adNotice, setAdNotice] = useState('');
  const [adBusy, setAdBusy] = useState(false);
  const adPrivacy = async () => {
    if (adPending.current) return;
    adPending.current = true;
    setAdBusy(true);
    setAdNotice('');
    try {
      const status = await showAdPrivacyOptions();
      if (status === 'not-required') setAdNotice('Google has no additional ad privacy choices for this device.');
      else if (status === 'busy') setAdNotice('Close the current ad or consent form before trying again.');
      else if (status !== 'shown') setAdNotice('Ad privacy choices are unavailable right now. Please try again later.');
    } catch {
      setAdNotice('Ad privacy choices are unavailable right now. Please try again later.');
    } finally { adPending.current = false; setAdBusy(false); }
  };
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deletionAction, setDeletionAction] = useState<'delete' | 'google' | null>(null);
  const deleting = deletionAction !== null;
  const [deleteError, setDeleteError] = useState('');
  const [reauthenticate, setReauthenticate] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const deletionTarget = useRef<string | undefined>(undefined);
  const serverDeleted = useRef(false);
  const [deletedOnServer, setDeletedOnServer] = useState(false);
  const deletionPending = useRef(false);
  const dismissDialog = () => {
    if (deletionPending.current || serverDeleted.current || pending.current) return;
    deletionTarget.current = undefined;
    if (dialog === 'logout') setError('');
    setPassword(''); setShowPassword(false); setDialog(null);
  };
  const openDeletion = () => {
    if (pending.current || deletionPending.current || serverDeleted.current || !session) return;
    deletionTarget.current = session.user.id;
    serverDeleted.current = false;
    setDeletedOnServer(false);
    setDeleteError(''); setPassword(''); setReauthenticate(false); setDialog('delete');
  };
  const deleteAccount = async () => {
    if (deletionPending.current || !deletionTarget.current || deletionTarget.current !== session?.user.id) return;
    deletionPending.current = true; setDeletionAction('delete'); setDeleteError('');
    try {
      if (!serverDeleted.current) {
        if (reauthenticate) {
          if (!session?.user.email || !password) throw new Error('Enter your password to confirm your identity.');
          const signedIn = await signIn(session.user.email, password);
          if (signedIn.user.id !== deletionTarget.current) throw new Error('Sign in to the account you chose to delete.');
          setPassword('');
        }
        await requestAccountDeletion(deletionTarget.current);
        serverDeleted.current = true;
        setDeletedOnServer(true);
      }
      await finishAccountDeletion(deletionTarget.current);
      setDialog(null);
      router.replace('/onboarding');
    } catch (cause) {
      if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'DELETED_ACCOUNT_CHANGED') {
        deletionTarget.current = undefined;
        serverDeleted.current = false;
        setPassword(''); setDialog(null); setError('Your previous account was deleted. Your current account and local data have been preserved.');
        return;
      }
      if (cause instanceof AccountDeletionError && cause.code === 'REAUTHENTICATION_REQUIRED') {
        setReauthenticate(true);
        if (!reauthenticate) return;
      }
      setDeleteError(serverDeleted.current ? 'Your account was deleted. Finish clearing this device to remove its local data.'
        : cause instanceof Error ? cause.message : 'Your account could not be deleted. Please try again.');
    } finally { deletionPending.current = false; setDeletionAction(null); }
  };
  const confirmGoogle = async () => {
    if (deletionPending.current || !deletionTarget.current || deletionTarget.current !== session?.user.id) return;
    deletionPending.current = true; setDeletionAction('google'); setDeleteError('');
    try {
      const destination = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/delete-account` : '/delete-account';
      setPassword('');
      setShowPassword(false);
      await signInWithGoogle(destination);
      // Closing the Android Custom Tab also resolves signInWithGoogle. Only
      // a completed, matching native attempt may navigate to deletion.
      if (Platform.OS !== 'web' && nativeAuthReturnPath() !== '/delete-account') return;
      setDialog(null);
      router.replace('/delete-account');
    }
    catch { setDeleteError('Google could not confirm your identity. Please try again.'); }
    finally { deletionPending.current = false; setDeletionAction(null); }
  };
  const logout = async () => {
    if (pending.current || dialog !== 'logout') return;
    pending.current = true; setBusy(true); setError('');
    try {
      if (session) await signOut();
      else await leaveDemo();
      setDialog(null);
    } catch {
      setError(session ? 'Could not sign out. Please try again.' : 'Could not leave demo mode. Please try again.');
    } finally { pending.current = false; setBusy(false); }
  };
  const review = (start: 'questions' | 'language') => {
    if (pending.current) return;
    // Keep completed setup intact so the startup guard cannot race this route.
    try { router.push({ pathname: '/onboarding', params: { start } }); }
    catch { setError('Could not open your preferences. Please try again.'); }
  };

  const displayDisabled = !display.loaded || display.saving;
  const leaveLabel = t(session ? 'Sign out' : 'Leave demo mode');
  const title = (text: string, icon: React.ComponentProps<typeof Icon>['name']) => (
    <View accessibilityRole="header" style={{ flexDirection: direction, alignItems: 'center', gap: 8 }}>
      <Icon name={icon} color={c.ink} size={20} />
      <Label bold size={17} style={{ flex: 1 }}>{t(text)}</Label>
    </View>
  );
  const toggle = (label: string, detail: string, checked: boolean, disabled: boolean, change: () => void) => (
    <Pressable accessibilityRole="switch" accessibilityLabel={t(label)} accessibilityHint={t(detail)}
      accessibilityState={{ checked, disabled }} disabled={disabled} onPress={change}
      style={({ pressed }) => ({ minHeight: 52, flexDirection: direction, alignItems: 'center', gap: 16, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1, gap: 4 }}>
        <Label bold>{t(label)}</Label>
        <Label size={13} color={c.muted}>{t(detail)}</Label>
      </View>
      <View style={{ width: 48, height: 28, padding: 4, borderRadius: 14, backgroundColor: checked ? c.action : '#8999AE', alignItems: checked ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' }}>
          {checked && <Icon name="checkmark" color={c.ink} size={16} />}
        </View>
      </View>
    </Pressable>
  );

  return <ReferenceScreen header={null} contentStyle={{ maxWidth: 680, gap: 16 }}>
    <View style={{ flexDirection: direction, alignItems: 'center', gap: 16 }}>
      <Pressable accessibilityLabel={t('Back')} accessibilityRole="button"
        onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')}
        style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 16, borderColor: c.line, borderWidth: 1, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}>
        <Icon name={rtl ? 'arrow-forward' : 'arrow-back'} color={c.ink} size={22} />
      </Pressable>
      <View accessibilityRole="header" style={{ flex: 1 }}>
        <Label bold size={26} color={c.ink}>{t('Settings')}</Label>
        <Label size={13} color={c.muted}>{demo ? t('Local practice profile') : session?.user.email || t('Practice explorer')}</Label>
      </View>
    </View>

    <ReferenceCard>
      {title('Display', 'phone-portrait-outline')}
      <Label bold>{amharic ? 'ገጽታ' : 'Appearance'}</Label>
      <View accessibilityRole="radiogroup" accessibilityLabel={amharic ? 'ገጽታ' : 'Appearance'} style={{ flexDirection: direction, flexWrap: 'wrap', gap: 8 }}>
        {(['system', 'light', 'dark'] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: mode === value }} onPress={() => setMode(value)}
          style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, backgroundColor: mode === value ? c.selection : c.white, borderColor: mode === value ? c.blue : c.line }}>
          <Label bold={mode === value} color={c.ink}>{amharic ? ({ system: 'እንደ ስልኩ', light: 'ብርሃን', dark: 'ጨለማ' })[value] : ({ system: 'System', light: 'Light', dark: 'Dark' })[value]}</Label>
        </Pressable>)}
      </View>
      {toggle(amharic ? 'ማውጫውን ሁልጊዜ አሳይ' : 'Always show navigation',
        amharic ? 'ሲጠፋ ከታች ያለውን መስመር ይንኩ ወይም ወደ ላይ ያንሸራትቱ።' : 'When hidden, tap the handle or swipe up to see your tabs.',
        !!display.alwaysShowNavigation, displayDisabled,
        () => { void display.save({ alwaysShowNavigation: !display.alwaysShowNavigation }).catch(() => undefined); })}
      <Label bold>{t('Screen rotation')}</Label>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Screen rotation')} style={{ flexDirection: direction, gap: 8, flexWrap: 'wrap' }}>
        {(['auto', 'portrait'] as const).map(value => {
          const checked = display.rotation === value;
          const label = t(value === 'auto' ? 'Auto-rotate' : 'Portrait only');
          return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={label}
            accessibilityState={{ checked, disabled: displayDisabled }} disabled={displayDisabled}
            onPress={() => { if (!checked) void display.setRotation(value).catch(() => undefined); }}
            style={({ pressed }) => ({
              flexBasis: 130, flexGrow: 1, minHeight: 48, flexDirection: direction, justifyContent: 'center',
              alignItems: 'center', padding: 12, gap: 8, borderRadius: 14, borderWidth: 1,
              borderColor: checked ? c.blue : c.line, backgroundColor: checked ? c.selection : c.white,
              opacity: displayDisabled ? 0.5 : pressed ? 0.65 : 1,
            })}>
            {checked && <Icon name="checkmark" color="#A9C9FF" size={17} />}
            <Label bold size={13} color={checked ? c.onSelection : c.ink} style={{ flexShrink: 1 }}>{label}</Label>
          </Pressable>;
        })}
      </View>
      <Label size={13} color={c.muted}>{t('Launch and setup stay in portrait. Auto-rotate follows your device settings where supported.')}</Label>
      <View style={{ height: 1, backgroundColor: c.line }} />
      {toggle('Immersive mode', amharic ? 'በልምምድ ጊዜ የስልኩን አሞሌዎች ደብቅ።' : 'Hide the system bars when Trade is idle.', display.immersive, displayDisabled,
        () => { void display.setImmersive(!display.immersive).catch(() => undefined); })}
      {!display.loaded && !display.error && <Label muted size={13}>{t('Loading display preferences…')}</Label>}
      {display.saving && <Label muted size={13}>{t('Saving display preferences…')}</Label>}
      {!!display.error && <View accessibilityRole="alert">
        <Label color={c.red}>{t(display.error)}</Label>
        <AppButton label={t('Retry display preferences')} variant="secondary" onPress={() => { void display.retry().catch(() => undefined); }} />
      </View>}
      {!!orientation.error && <View accessibilityRole="alert">
        <Label color={c.red}>{t(orientation.error)}</Label>
        <AppButton label={t('Retry screen rotation')} variant="secondary" onPress={retryOrientation} />
      </View>}
    </ReferenceCard>

    <ReferenceCard>
      {title('Notifications', 'notifications-outline')}
      {toggle('Daily practice reminder', 'Show a reminder when you visit Profile. No push notifications.', practiceReminder === true, false,
        () => update({ practiceReminder: !practiceReminder }))}
    </ReferenceCard>

    <ReferenceCard>
      {title('Learning preferences', 'options-outline')}
      <Pressable accessibilityRole="button" accessibilityLabel={t('Language')}
        accessibilityValue={{ text: languageInfo(language).nativeName }} onPress={() => setDialog('language')}
        style={({ pressed }) => ({ minHeight: 48, flexDirection: direction, alignItems: 'center', gap: 8, opacity: pressed ? 0.65 : 1 })}>
        <Icon name="language-outline" />
        <Label bold style={{ flex: 1 }}>{t('Language')}</Label>
        <Label style={{ flexShrink: 1 }}>{languageInfo(language).nativeName}</Label>
        <Icon name={rtl ? 'chevron-back' : 'chevron-forward'} />
      </Pressable>
      <View style={{ height: 1, backgroundColor: c.line }} />
      <View style={{ gap: 4 }}>
        <Label bold>{t('Your goal')}</Label>
        <Label color={c.muted}>{t(preferences.goal || 'Explore financial markets')}</Label>
      </View>
      <AppButton label={t('Onboarding questions')} variant="secondary" icon="options-outline" onPress={() => review('questions')} disabled={busy} />
      <AppButton label={t('Replay onboarding')} variant="secondary" icon="refresh-outline" onPress={() => review('language')} disabled={busy} />
      <Label size={13} color={c.muted}>{t('Review your language and three setup answers. Your virtual funds and lesson progress stay on this device.')}</Label>
      {!!error && !dialog && <View accessibilityRole="alert"><Label color={c.red}>{t(error)}</Label></View>}
    </ReferenceCard>

    <ReferenceCard>
      {title('Practice tools', 'stats-chart-outline')}
      <AppButton label={t('Portfolio & performance')} variant="secondary" icon="pie-chart-outline" onPress={() => router.push('/portfolio')} />
      <AppButton label={t('Chart coach')} variant="secondary" icon="scan-outline" onPress={() => router.push('/chart-coach')} />
      <AppButton label={t('Market reading')} variant="secondary" icon="newspaper-outline" onPress={() => router.push('/news')} />
    </ReferenceCard>

    <ReferenceCard>
      {title('Help & privacy', 'shield-checkmark-outline')}
      {(session || (demo && Platform.OS === 'android')) && <AppButton
        label={language === 'am' ? 'ምትኬና መልሶ ማግኛ' : 'Backup & restore'}
        icon="cloud-upload-outline" variant="secondary" onPress={() => router.push('/backup')} />}
      <AppButton label={t('Send feedback')} variant="secondary" icon="chatbubble-ellipses-outline" onPress={() => router.push('/feedback')} />
      <AppButton label={t('Trading disclaimer')} variant="secondary" icon="information-circle-outline" onPress={() => router.push('/disclaimer')} />
      <AppButton label={t('About your data')} variant="secondary" icon="shield-checkmark-outline" onPress={() => setDialog('privacy')} />
      {supportsLearningAds && <AppButton label={t('Ad privacy options')} icon="options-outline" variant="secondary" busy={adBusy} onPress={adPrivacy} />}
      {!!adNotice && <View accessibilityLiveRegion="polite"><Label color={c.muted}>{t(adNotice)}</Label></View>}
      <AppButton label={t('Privacy policy')} variant="secondary" icon="document-text-outline" onPress={() => router.push('/privacy-policy')} />
      <AppButton label={t('Account deletion instructions')} variant="secondary" icon="document-text-outline" onPress={() => router.push('/delete-account')} />
    </ReferenceCard>

    <ReferenceCard>
      {title('Your account', 'person-outline')}
      <AppButton label={leaveLabel} variant="secondary" icon="log-out-outline" disabled={busy || deleting}
        onPress={() => { setDialog('logout'); setError(''); }} />
      {!!session && <AppButton label={t('Delete account')} variant="danger" icon="trash-outline" onPress={openDeletion} disabled={busy || deleting} />}
    </ReferenceCard>
    <View style={{ paddingHorizontal: 8, paddingBottom: 16 }}><BuildIdentity /></View>

    {dialog === 'language' && <Sheet visible title={t('Language')} closeLabel={t('Close')} onClose={dismissDialog}>
      <LanguageSelector light value={language} onSelect={value => { update({ language: value }); dismissDialog(); }} />
      <Label size={13} color={c.muted}>{t('Setup and main tabs support 10 languages. The 83 lessons have English and draft Amharic activities. Other languages use the English course. Amharic awaits fluent review.')}</Label>
    </Sheet>}

    {dialog === 'logout' && <Sheet visible title={t('Leave your workspace?')} closeLabel={t('Close')} onClose={dismissDialog}>
      <Label>{t('Your local virtual trades, learning progress and preferences remain on this device.')}</Label>
      {!!error && <View accessibilityRole="alert"><Label color={c.red}>{t(error)}</Label></View>}
      <AppButton label={leaveLabel} busy={busy} onPress={logout} />
      <AppButton label={t('Cancel')} variant="secondary" disabled={busy} onPress={dismissDialog} />
    </Sheet>}

    {dialog === 'delete' && <Sheet visible title={t('Permanently delete your account?')} closeLabel={t('Close')} onClose={dismissDialog}>
      <Label bold>{session?.user.email}</Label>
      <Label>{language === 'am' ? 'የመለያ ምትኬዎም ይሰረዛል። ያስቀመጧቸው ፋይሎች አይሰረዙም።' : 'Account deletion also removes your cloud backup. Exported files stay with you.'}</Label>
      <Label>{t('All your account data will be permanently deleted, including your profile, feedback and saved review usage. This account’s trades, journal, replay data, challenges, lesson progress and preferences will be deleted from this device. Demo records and other accounts stay separate. This cannot be undone.')}</Label>
      <Label muted>{t('Local practice data on other devices and files you shared elsewhere must be removed there.')}</Label>
      {reauthenticate && !deletedOnServer && <>
        <Label muted>{t('For your security, sign in again before deleting your account.')}</Label>
        <AppInput label={t('Confirm password')} value={password} onChangeText={setPassword} secureTextEntry={!showPassword}
          autoComplete="current-password" autoCapitalize="none" autoCorrect={false} editable={!deleting} />
        <AppButton label={t(showPassword ? 'Hide password' : 'Show password')} variant="ghost" icon={showPassword ? 'eye-off-outline' : 'eye-outline'}
          disabled={deleting} onPress={() => setShowPassword(value => !value)} />
        {googleAuthEnabled && <>
          <Label size={13}>{t('These options open a secure browser tab. Use email to stay in PipWise.')}</Label>
          <AppButton label={t('Confirm with Google')} variant="secondary" busy={deletionAction === 'google'} disabled={deleting} onPress={confirmGoogle} />
        </>}
      </>}
      {!!deleteError && <View accessibilityRole="alert"><Label color={c.red}>{t(deleteError)}</Label></View>}
      <AppButton label={t(deletedOnServer ? 'Finish clearing this device' : 'Confirm deletion')} variant="danger" busy={deletionAction === 'delete'} disabled={deleting} onPress={deleteAccount} />
      {!deletedOnServer && <AppButton label={t('Keep my account')} variant="secondary" disabled={deleting} onPress={dismissDialog} />}
    </Sheet>}
    {dialog === 'privacy' && <Sheet visible title={t('About your data')} closeLabel={t('Close')} onClose={dismissDialog}>
      <Label>{language === 'am' ? 'ምትኬ ማዘጋጀት አማራጭ ነው። የግል ማስታወሻዎችም ይካተታሉ።' : 'Backups are optional and can include private notes. Check Backup & restore for details.'}</Label>
      <Label>{t('Preferences, virtual trades, journal entries, parsed replay data, challenge results and learning activity stay on this device. Anyone using this demo can read demo entries. Local practice storage is not encrypted. Native sign-in credentials use secure device storage.')}</Label>
      <Label muted>{t('When you create an account, Neon Auth processes your name, email and authentication information. Your country and optional phone number are saved to the account backend. Feedback you submit includes your message, account identifier, rating, category, app version, platform and language. You can report an AI response privately without attaching the response or your input.')}</Label>
      <Label muted>{t('Provider charts can load TradingView content. Chart files are read only after you select them. Optional photo reviews send your chosen image and study notes to the displayed AI provider with your consent. For trade explanations you can approve sending just the trade side and outcome category.')}</Label>
      <Label muted>{t('Puzzle cards use public examples. An optional learning report shares your exercise count, first-answer comparison and a topic you got right. You choose what to send after previewing it.')}</Label>
      {supportsLearningAds && <Label muted>{t('Learn may show an ad between completed chapters. You can watch one ad for a bonus exercise. All lessons are free. Google may collect your IP address, device identifiers, interactions and diagnostics. You can review available choices in Settings under Ad privacy options.')}</Label>}
      <Label muted>{t('Read the privacy policy for operator contact details, retention and account deletion instructions.')}</Label>
      <AppButton label={t('Close')} onPress={dismissDialog} />
    </Sheet>}
  </ReferenceScreen>;
}
