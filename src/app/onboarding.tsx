import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Easing, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppLogo } from '../components/AppLogo';
import { LanguageSelector } from '../components/LanguageSelector';
import { ScreenSystemBars } from '../components/ScreenSystemBars';
import { Icon, Label, Row } from '../components/design';
import { lightHaptic } from '../lib/haptics';
import { Language, languages } from '../lib/languages';
import { hasCompleteOnboardingAnswers, onboardingQuestions, onboardingStartStep, onboardingText } from '../lib/onboarding';
import { useSession } from '../lib/session';
import { StartupTimeoutError } from '../lib/startupTasks';
import { fonts, ThemeSurface } from '../lib/theme';
import { useReducedMotion } from '../lib/useReducedMotion';
import { CURRENT_ONBOARDING_VERSION, OnboardingStep, Preferences, useWorkspace } from '../lib/workspace';

const ink = '#091427';
const muted = '#415C81';
const lime = '#A9C9FF';

function saveError(cause: unknown) {
  return cause instanceof StartupTimeoutError ? 'Saving took too long. Please try again.' : 'Could not save your setup. Please try again.';
}

export default function Onboarding() {
  const { loaded, onboardingDraft, preferences, onboardingVersion } = useWorkspace();
  const { onboarded, onboardingPreviewActive } = useSession();
  const { start } = useLocalSearchParams<{ start?: string | string[] }>();
  const explicitStart = start === 'questions' || start === 'language';
  const complete = onboardingVersion >= CURRENT_ONBOARDING_VERSION && hasCompleteOnboardingAnswers(preferences);
  const reviewing = explicitStart && onboarded && complete && !onboardingPreviewActive;
  const initialStep = explicitStart ? onboardingStartStep(start) : onboardingDraft?.step ?? (!onboarded && complete ? 3 : 0);
  return <ThemeSurface tone="light">{loaded ? <OnboardingWizard initialStep={initialStep} reviewing={reviewing} /> : null}</ThemeSurface>;
}

function OnboardingWizard({ initialStep, reviewing }: { initialStep: OnboardingStep; reviewing: boolean }) {
  const { start } = useLocalSearchParams<{ start?: string | string[] }>();
  const { language, preferences, onboardingDraft, persistOnboarding, persistOnboardingDraft } = useWorkspace();
  const { finishOnboarding, onboardingPreviewActive, session, leaveDemo } = useSession();
  const { width, fontScale } = useWindowDimensions();
  const small = width < 360 || fontScale > 1.25;
  const reducedMotion = useReducedMotion();
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const saving = useRef(false);
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [draft, setDraft] = useState(() => {
    const savedDraft = reviewing ? null : onboardingDraft;
    const source = savedDraft?.preferences ?? preferences;
    // Unsupported legacy options have no checkbox to remove them. Keep saved
    // preferences intact until the learner explicitly completes setup.
    return {
      language: savedDraft?.language ?? language,
      preferences: {
        experience: onboardingQuestions[0].options.some(option => option.value === source.experience) ? source.experience : '',
        markets: source.markets.filter(market => onboardingQuestions[1].options.some(option => option.value === market)),
        goal: onboardingQuestions[2].options.some(option => option.value === source.goal) ? source.goal : '',
      },
    };
  });
  const latest = useRef(draft);
  const { language: draftLanguage, preferences: { experience, markets, goal } } = draft;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tx = (text: string) => onboardingText(draftLanguage, text);
  const rtl = languages.find(item => item.code === draftLanguage)?.rtl ?? false;
  const textStyle = { textAlign: rtl ? 'right' as const : 'left' as const, writingDirection: rtl ? 'rtl' as const : 'ltr' as const };
  const question = step > 0 ? onboardingQuestions[step - 1] : null;
  const valid = step === 1 ? !!experience : step === 2 ? markets.length > 0 : step === 3 ? !!goal : true;

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [step]);

  const moveBack = useCallback(async () => {
    if (saving.current) return;
    if (reviewing && step === initialStep) { router.dismissTo('/settings'); return; }
    if (step === 0) return;
    saving.current = true; setBusy(true); setError('');
    const previous = (step - 1) as OnboardingStep;
    try {
      if (!reviewing) {
        await persistOnboardingDraft(latest.current.preferences, latest.current.language, previous);
        if (start === 'questions' || start === 'language') router.setParams({ start: undefined });
      }
      setStep(previous);
    } catch (cause) { setError(saveError(cause)); }
    finally { saving.current = false; setBusy(false); }
  }, [initialStep, persistOnboardingDraft, reviewing, start, step]);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saving.current) return true;
      if (step === 0 && !reviewing) return false;
      void moveBack();
      return true;
    });
    return () => subscription.remove();
  }, [moveBack, reviewing, step]));

  const next = async () => {
    if (saving.current || !valid) return;
    saving.current = true; setBusy(true); setError('');
    const { preferences: answers, language: selectedLanguage } = latest.current;
    try {
      if (step < 3 || !hasCompleteOnboardingAnswers(answers)) {
        const nextStep = step === 3 ? 1 : (step + 1) as OnboardingStep;
        if (!reviewing) {
          await persistOnboardingDraft(answers, selectedLanguage, nextStep);
          if (start === 'questions' || start === 'language') router.setParams({ start: undefined });
        }
        lightHaptic(); setStep(nextStep);
      } else {
        // A development preview deliberately exercises sign-in after setup.
        if (onboardingPreviewActive && !session) await leaveDemo();
        await persistOnboarding(answers, selectedLanguage);
        if (reviewing) router.dismissTo('/settings');
        else await finishOnboarding();
      }
    } catch (cause) { setError(saveError(cause)); }
    finally { saving.current = false; setBusy(false); }
  };

  const remember = (answers: Preferences, selectedLanguage: Language) => {
    if (saving.current) return;
    lightHaptic();
    setError('');
    const selection = { language: selectedLanguage, preferences: answers };
    latest.current = selection;
    setDraft(selection);
    // A review may be cancelled. Only Save commits its changes.
    if (reviewing) return;
    // Workspace serializes selections and navigation in the same write queue.
    // A failed, superseded selection must not obscure the next step.
    void persistOnboardingDraft(answers, selectedLanguage, step).catch(cause => {
      if (latest.current === selection && !saving.current) setError(saveError(cause));
    });
  };
  const choose = (value: string) => {
    const current = latest.current.preferences;
    if (step === 1) remember({ ...current, experience: value }, draftLanguage);
    else if (step === 3) remember({ ...current, goal: value }, draftLanguage);
    else remember({ ...current, markets: current.markets.includes(value)
      ? current.markets.filter(item => item !== value) : [...current.markets, value] }, draftLanguage);
  };

  return <SafeAreaView style={styles.screen}>
    <ScreenSystemBars style="dark" backgroundColor="#F6F8FC" />
    <View style={styles.frame}>
      <Row style={{ ...styles.header, flexDirection: rtl ? 'row-reverse' : 'row' }}>
        <Row style={{ justifyContent: 'flex-start', flexDirection: rtl ? 'row-reverse' : 'row', gap: 10 }}>
          {step > 0 || reviewing ? <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={tx('Back')} accessibilityState={{ disabled: busy }} onPress={() => { void moveBack(); }} style={({ pressed }) => [styles.back, { opacity: busy ? 0.4 : pressed ? 0.6 : 1 }]}><Icon name={rtl ? 'arrow-forward' : 'arrow-back'} size={20} color={ink} /></Pressable> : <AppLogo size={40} decorative />}
          {fontScale < 1.7 && <Label bold size={22} color={ink} style={{ fontFamily: fonts.extraBold, letterSpacing: -0.8 }}>pipwise<Label size={22} color="#AFC3E3">.</Label></Label>}
        </Row>
        <View style={styles.stepBadge}><Label size={13} bold color={ink}>{step + 1} / 4</Label></View>
      </Row>
      <View accessibilityRole="progressbar" accessibilityLabel={step === 0 ? tx('Choose your language') : `${tx('Question')} ${step} ${tx('of')} 3`} accessibilityValue={{ min: 1, max: 4, now: step + 1 }} aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1} style={[styles.progress, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>{[0, 1, 2, 3].map(value => <View key={value} style={{ flex: 1, height: 4, borderRadius: 3, backgroundColor: value < step ? '#AFC3E3' : value === step ? ink : '#D4DDEC' }} />)}</View>
      <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: small ? 16 : 24, paddingTop: small ? 16 : 24, paddingBottom: 16, flexGrow: 1 }}>
        <StepEntrance key={step} reducedMotion={reducedMotion !== false}>
          {step === 0 ? <View style={{ gap: 16 }}>
            <View style={[styles.welcome, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <View accessibilityRole="header"><Label size={small ? 18 : 20} bold color={lime} style={textStyle}>{tx('Welcome to PipWise')}</Label></View>
                <Label size={14} color="#FFFFFF" style={textStyle}>{tx('Learn trading. Practice without risking real money.')}</Label>
              </View>
              {!small && <WelcomeCandles />}
            </View>
            <Label size={20} bold color={ink} style={textStyle}>{tx('Choose your language')}</Label>
            <LanguageSelector light value={draftLanguage} onSelect={value => remember(latest.current.preferences, value)} disabled={busy} />
            {!reviewing && <Label size={12} color={muted} style={textStyle}>{tx('Your language and progress are saved as you go.')}</Label>}
          </View> : question && <View style={{ gap: 16 }}>
            <View style={{ gap: 8 }}>
              <View accessibilityRole="header">
                <Label bold size={small ? 23 : 28} color={ink} style={{ ...textStyle, fontFamily: fonts.extraBold, letterSpacing: rtl || draftLanguage === 'am' ? 0 : -0.8, lineHeight: small ? 30 : 36 }}>{tx(question.title)}</Label>
              </View>
              <Label size={14} color={muted} style={textStyle}>{tx(question.detail)}</Label>
            </View>
            <View accessibilityRole={step === 2 ? undefined : 'radiogroup'} style={{ gap: 8 }}>
              {question.options.map(option => <ChoiceCard key={option.value} title={tx(option.value)} detail={tx(option.detail)} icon={option.icon} selected={step === 1 ? experience === option.value : step === 3 ? goal === option.value : markets.includes(option.value)} multiple={step === 2} disabled={busy} rtl={rtl} onPress={() => choose(option.value)} />)}
            </View>
            {step === 2 && <Label size={12} color={muted} style={textStyle}>{tx('Select all that apply')} · {markets.length}</Label>}
          </View>}
        </StepEntrance>
      </ScrollView>
      <View style={styles.footer}>
        {!valid && !error && <Row style={{ justifyContent: 'flex-start', flexDirection: rtl ? 'row-reverse' : 'row', gap: 7 }}><Icon name="radio-button-off-outline" color={muted} size={14} /><Label size={12} color={muted} style={{ ...textStyle, flex: 1 }}>{tx(step === 2 ? 'Choose at least one market to continue.' : 'Choose an answer to continue.')}</Label></Row>}
        {!!error && <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.error, { flexDirection: rtl ? 'row-reverse' : 'row' }]}><Icon name="alert-circle-outline" color="#A52D35" size={17} /><Label size={12} color="#A52D35" style={{ ...textStyle, flex: 1 }}>{tx(error)}</Label></View>}
        <Pressable accessibilityRole="button" accessibilityLabel={tx(step === 0 ? 'Continue to questions' : step === 3 ? 'Save & continue' : 'Continue')} accessibilityState={{ disabled: !valid || busy, busy }} aria-disabled={!valid || busy} disabled={!valid || busy} onPress={() => { void next(); }} style={({ pressed }) => [styles.next, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: valid ? lime : '#D4DDEC', opacity: pressed ? 0.7 : 1 }]}><Label bold size={14} color={valid ? ink : '#5477AC'} style={{ ...textStyle, flex: 1 }}>{tx(busy ? 'Saving your preferences…' : step === 0 ? 'Continue to questions' : step === 3 ? 'Save & continue' : 'Continue')}</Label><View style={[styles.nextIcon, { backgroundColor: valid ? ink : '#D4DDEC' }]}>{busy ? <ActivityIndicator size="small" color={lime} /> : <Icon name={rtl ? 'arrow-back' : 'arrow-forward'} size={18} color={valid ? lime : '#5477AC'} />}</View></Pressable>
        <Label size={11} color={muted} style={{ textAlign: 'center', writingDirection: rtl ? 'rtl' : 'ltr' }}>{tx(step === 3 ? 'Preferences stay on this device. Change them anytime in your profile.' : 'Educational app · No real-money trading.')}</Label>
      </View>
    </View>
  </SafeAreaView>;
}

function WelcomeCandles() {
  return <View style={styles.candles} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
    {[6, 18, 12, 24, 32].map((bottom, index) => (
      <View key={index} style={{ bottom, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ height: 28, width: 2, backgroundColor: index === 2 ? '#FFA59F' : lime }} />
        <View style={{ position: 'absolute', height: index === 2 ? 10 : 16, width: 7, borderRadius: 2, backgroundColor: index === 2 ? '#FFA59F' : lime }} />
      </View>
    ))}
  </View>;
}

function StepEntrance({ children, reducedMotion }: { children: React.ReactNode; reducedMotion: boolean }) {
  const [entrance] = useState(() => new Animated.Value(reducedMotion ? 1 : 0));
  useEffect(() => {
    const fallback = setTimeout(() => entrance.setValue(1), 400);
    const animation = Animated.timing(entrance, { toValue: 1, duration: reducedMotion ? 0 : 250, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web', isInteraction: false });
    animation.start(({ finished }) => { if (finished) clearTimeout(fallback); });
    return () => { clearTimeout(fallback); animation.stop(); };
  }, [entrance, reducedMotion]);
  return <Animated.View style={{ opacity: entrance, transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>{children}</Animated.View>;
}

function ChoiceCard({ title, detail, icon, selected, multiple, disabled, rtl, onPress }: {
  title: string; detail: string; icon: React.ComponentProps<typeof Icon>['name']; selected: boolean; multiple: boolean; disabled: boolean; rtl: boolean; onPress: () => void;
}) {
  const textStyle = { textAlign: rtl ? 'right' as const : 'left' as const, writingDirection: rtl ? 'rtl' as const : 'ltr' as const };
  return <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={`${title}. ${detail}`} accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.choice, { flexDirection: rtl ? 'row-reverse' : 'row', borderColor: selected ? '#7CA6F1' : '#D4DDEC', backgroundColor: selected ? lime : '#FFFFFF', opacity: disabled ? 0.55 : pressed ? 0.7 : 1 }]}>
    <View style={[styles.choiceIcon, { backgroundColor: selected ? ink : '#EAF1FF' }]}><Icon name={icon} color={selected ? lime : '#415C81'} size={22} /></View>
    <View style={{ flex: 1, gap: 3 }}><Label bold size={15} color={ink} style={textStyle}>{title}</Label><Label size={12} color={selected ? '#163E98' : muted} style={textStyle}>{detail}</Label></View>
    <View style={{ width: 21, height: 21, borderRadius: multiple ? 6 : 11, borderWidth: selected ? 0 : 1.5, borderColor: '#D4DDEC', backgroundColor: selected ? ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{selected && <Icon name="checkmark" size={13} color={lime} />}</View>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  frame: { flex: 1, maxWidth: 540, width: '100%', alignSelf: 'center' },
  header: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 12 },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D4DDEC', backgroundColor: '#FFFFFF', borderRadius: 16 },
  stepBadge: { minWidth: 56, minHeight: 32, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#EAF1FF', alignItems: 'center', justifyContent: 'center' },
  progress: { gap: 6, paddingHorizontal: 24 },
  welcome: { backgroundColor: ink, padding: 16, borderRadius: 20, alignItems: 'center', gap: 16 },
  candles: { height: 64, flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 5 },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12, gap: 8, backgroundColor: '#F6F8FC', borderTopWidth: 1, borderColor: '#D4DDEC' },
  next: { minHeight: 58, paddingLeft: 21, paddingRight: 11, paddingVertical: 9, gap: 10, alignItems: 'center', justifyContent: 'space-between', borderRadius: 20 },
  nextIcon: { width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, backgroundColor: '#FBE8E6', borderRadius: 12 },
  choice: { minHeight: 72, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 12 },
  choiceIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
});
