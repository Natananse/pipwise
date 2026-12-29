import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { PracticeReminder } from '../../components/PracticeReminder';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { AvatarId, AvatarPortrait } from '../../components/AvatarPortrait';
import { RegistrationFields } from '../../components/RegistrationFields';
import { ScreenSystemBars } from '../../components/ScreenSystemBars';
import { AppButton, AppInput, Icon, Label, Sheet } from '../../components/design';
import { referenceColors as c } from '../../components/reference';
import { lessons } from '../../lib/lessons';
import { normalizeProfileName, profileNameMaxLength } from '../../lib/accountProfile';
import { getAccountDetails, saveAccountDetails, syncPendingRegistrationDetails, type AccountDetails } from '../../lib/accountDetails';
import { normalizeRegistrationDetails, registrationCountry } from '../../lib/registrationDetails';
import { useDemoMarket } from '../../lib/demoMarketProvider';
import { languageInfo } from '../../lib/languages';
import { contentBottomPadding, floatingFooterBottom, navigationLayout, scrolledSurfaceAtTop, tabBarClearance } from '../../lib/navigation';
import { money } from '../../lib/market';
import { updateDisplayName } from '../../lib/neonAuth';
import { resolveProfileIdentity } from '../../lib/profileIdentity';
import { useSession } from '../../lib/session';
import { withStartupTimeout } from '../../lib/startupTasks';
import { initialWallet, pnl, Position, summary } from '../../lib/simulator';
import { fonts, ThemeSurface } from '../../lib/theme';
import { useWorkspace } from '../../lib/workspace';
import { responsiveLayout } from '../../lib/responsiveLayout';

export default function Profile() {
  return <ThemeSurface tone="light"><ProfileWorkspace /></ThemeSurface>;
}

function ProfileWorkspace() {
  const { session, demo, accountDetailsError, retryAccountDetails } = useSession();
  const { wallet, completed, profile, preferences, language, update, storageError, practiceReminder, t } = useWorkspace();
  const am = language === 'am';
  const motionAllowed = useReducedMotion() === false;
  const identity = resolveProfileIdentity(session, profile);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = responsiveLayout({ width, height, insets }).compactHeight;
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const carousel = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const selectedPage = useRef(0);
  const [cardWidth, setCardWidth] = useState(Math.min(width - 32, 940));
  useEffect(() => { carousel.current?.scrollTo({ x: selectedPage.current * cardWidth, animated: false }); }, [cardWidth]);
  const [trades, setTrades] = useState<'Open' | 'Closed'>('Open');
  const [editor, setEditor] = useState(false);
  const [brokerGuide, setBrokerGuide] = useState(false);
  const [draftName, setDraftName] = useState(identity.editableName);
  const [draftAvatar, setDraftAvatar] = useState<AvatarId>(identity.avatarId);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const editingAccount = useRef<string | undefined>(undefined);
  const currentAccount = useRef(session?.user.id);
  useEffect(() => { currentAccount.current = session?.user.id; }, [session?.user.id]);
  const [accountDetails, setAccountDetails] = useState<{ accountId: string; value: AccountDetails | null } | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(Boolean(session));
  const [detailsError, setDetailsError] = useState('');
  const [detailsAttempt, setDetailsAttempt] = useState(0);
  const [draftCountryCode, setDraftCountryCode] = useState('');
  const [draftPhoneNumber, setDraftPhoneNumber] = useState('');
  const contactDraftTouched = useRef(false);
  const contactDetails = accountDetails?.accountId === session?.user.id ? accountDetails?.value : null;
  const contactEditable = !!session && !detailsLoading && !detailsError && accountDetails?.accountId === session.user.id;
  const accountId = session?.user.id;
  const accountEmail = session?.user.email;
  const needsQuotes = wallet.positions.some(position => position.pricingSource === 'moving-demo-v1');
  const { quotes, ready: demoQuotesReady } = useDemoMarket({ active: needsQuotes, observe: needsQuotes });
  const stats = summary(wallet, quotes);
  const gain = stats.equity === null ? null : (stats.equity / initialWallet.cash - 1) * 100;
  const wins = wallet.history.filter(position => (position.pnl ?? 0) > 0).length;
  const complete = lessons.filter(lesson => completed.includes(lesson.id)).length;
  const positions = trades === 'Open' ? wallet.positions : wallet.history;
  const nickname = !identity.editableName && am ? (demo ? 'የልምምድ ነጋዴ' : 'የPipWise አባል') : identity.displayName;
  const wide = width > navigationLayout.wideBreakpoint;
  const heroHeight = (compact ? 144 : 176) + insets.top;
  const clearance = { bottomInset: insets.bottom, wide, tabRoute: true };
  const dock = wide ? 0 : tabBarClearance(insets.bottom, width > height);
  const footerSpace = contentBottomPadding({ ...clearance, contentGap: wide ? 40 : 22 });
  const [heroEnd, setHeroEnd] = useState(heroHeight);
  const [bodyAtTop, setBodyAtTop] = useState(false);
  const scrollOffset = useRef(0);
  const updateTopSurface = (offset: number, darkSurfaceEnd = heroEnd) => {
    const next = scrolledSurfaceAtTop({ scrollOffset: offset, surfaceTop: darkSurfaceEnd });
    if (next !== bodyAtTop) setBodyAtTop(next);
  };
  useEffect(() => {
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setAccountDetails(null);
      setDetailsError('');
      if (!accountId) { setDetailsLoading(false); return; }
      const account = { user: { id: accountId, email: accountEmail } };
      setDetailsLoading(true);
      try {
        await syncPendingRegistrationDetails(account);
        const details = await getAccountDetails();
        if (active && currentAccount.current === account.user.id) {
          setAccountDetails({ accountId: account.user.id, value: details });
          if (editingAccount.current === account.user.id && !contactDraftTouched.current) {
            setDraftCountryCode(details?.countryCode || ''); setDraftPhoneNumber(details?.phoneNumber || '');
          }
        }
      } catch (error) {
        if (active && currentAccount.current === account.user.id) setDetailsError(error instanceof Error ? error.message : 'Could not load your account details. Please retry.');
      } finally { if (active) setDetailsLoading(false); }
    })();
    return () => { active = false; };
  }, [accountId, accountEmail, detailsAttempt]);
  const openEditor = () => {
    editingAccount.current = session?.user.id;
    contactDraftTouched.current = false;
    setDraftName(identity.editableName); setDraftAvatar(identity.avatarId);
    setDraftCountryCode(contactDetails?.countryCode || ''); setDraftPhoneNumber(contactDetails?.phoneNumber || '');
    setSaveError(''); setEditor(true);
  };
  const saveProfile = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSaveError('');
    setSaving(true);
    let nameSaved = false;
    try {
      if (editingAccount.current !== session?.user.id) throw new Error('Your account changed. Reopen the profile editor to continue.');
      const displayName = normalizeProfileName(draftName);
      if (session) {
        const details = contactEditable && contactDraftTouched.current ? normalizeRegistrationDetails({ countryCode: draftCountryCode, phoneNumber: draftPhoneNumber }) : null;
        const account = await withStartupTimeout(updateDisplayName(displayName), 'Saving your profile took too long. Check your connection and try again.', 25000);
        if (account.user.id !== session.user.id || currentAccount.current !== session.user.id) throw new Error('Your account changed. Reopen the profile editor to continue.');
        nameSaved = true;
        if (details) {
          const savedDetails = await saveAccountDetails(details);
          if (currentAccount.current !== session.user.id) throw new Error('Your account changed. Reopen the profile editor to continue.');
          setAccountDetails({ accountId: session.user.id, value: savedDetails });
        }
        update({ profile: { displayName: account.user.name || displayName, avatarId: draftAvatar, accountId: account.user.id } });
      } else update({ profile: { displayName, avatarId: draftAvatar } });
      setEditor(false);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Could not save your profile. Please try again.';
      setSaveError(nameSaved && currentAccount.current === session?.user.id ? `Your name was saved, but your contact details were not. ${detail}` : detail);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return <View style={{ flex: 1, backgroundColor: c.bg }}>
    <ScreenSystemBars style={bodyAtTop ? 'dark' : 'light'} navigationStyle="dark" backgroundColor={c.bg} />
    <ScrollView ref={scroll} style={{ marginBottom: dock }} showsVerticalScrollIndicator={false} scrollEventThrottle={16} onScroll={event => {
      scrollOffset.current = event.nativeEvent.contentOffset.y;
      updateTopSurface(scrollOffset.current);
    }} contentContainerStyle={{ paddingBottom: footerSpace - dock, flexGrow: 1 }}>
      <View onLayout={event => {
        const end = event.nativeEvent.layout.y + event.nativeEvent.layout.height;
        setHeroEnd(end);
        updateTopSurface(scrollOffset.current, end);
      }} style={{ minHeight: heroHeight, backgroundColor: c.charcoal }}>
        <SafeAreaView edges={['top', 'left', 'right']} style={{ width: '100%', maxWidth: 1000, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 48 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: compact ? 4 : 8 }}>
            <Label size={16} color="white" bold>{t('Profile')}</Label>
            <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የመገለጫ ቅንብሮች' : 'Profile settings'} onPress={() => router.push('/settings')} style={({ pressed }) => [styles.heroButton, { opacity: pressed ? 0.65 : 1 }]}>
              <Icon name="settings-outline" size={19} color="#C8F169" />
              <Label bold size={13} color="white">{am ? 'ቅንብሮች' : 'Settings'}</Label>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={am ? 'መገለጫና ምስልዎን ያስተካክሉ' : 'Edit your profile and avatar'} onPress={openEditor} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 8, opacity: pressed ? 0.8 : 1 })}>
            <View><AvatarPortrait avatar={identity.avatarId} size={compact ? 60 : 76} />
              <View style={styles.editBadge}><Icon name="pencil-outline" size={15} color={c.charcoal} /></View>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Label bold color="white" size={compact || width < 360 ? 20 : 23}>{nickname}</Label>
              <Label color="#D4DCD4" size={12}>{identity.email || (demo ? (am ? 'የልምምድ ሂሳብ · ምናባዊ ገንዘብ' : 'Demo account · Virtual funds') : (am ? 'የልምምድ ሂሳብ' : 'Practice account'))}</Label>
            </View>
          </Pressable>
        </SafeAreaView>
      </View>
      <View style={{ maxWidth: 1000, width: '100%', alignSelf: 'center', paddingLeft: (wide ? 30 : 16) + insets.left, paddingRight: (wide ? 30 : 16) + insets.right, marginTop: -24, gap: 16 }}>
        <View onLayout={event => setCardWidth(event.nativeEvent.layout.width)} style={styles.statsCard}>
          <ScrollView ref={carousel} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => { const next = Math.max(0, Math.min(1, Math.round(event.nativeEvent.contentOffset.x / Math.max(1, event.nativeEvent.layoutMeasurement.width)))); selectedPage.current = next; setPage(next); }}>
            <View style={[styles.statPage, { width: cardWidth }]}>
              <StatCell icon="trending-up-outline" value={demoQuotesReady ? gain === null ? '—' : `${Math.abs(gain) < 0.005 ? '0' : gain.toFixed(2)}%` : '…'} caption={am ? 'አጠቃላይ ውጤት' : 'Total return'} onPress={() => router.push('/portfolio')} />
              <StatCell icon="wallet-outline" value={demoQuotesReady ? money(stats.equity).replace(/\.00$/, '') : '…'} caption={am ? 'ፖርትፎሊዮ' : 'Portfolio'} onPress={() => router.push('/portfolio')} divided />
              <StatCell icon="people-outline" caption={am ? 'ጓደኞች' : 'Friends'} action={am ? 'ጋብዝ' : 'INVITE'} onPress={() => router.push('/invite')} divided />
            </View>
            <View style={[styles.statPage, { width: cardWidth }]}>
              <StatCell icon="school-outline" value={`${complete}/${lessons.length}`} caption={am ? 'ትምህርቶች' : 'Lessons'} onPress={() => router.push('/learn')} />
              <StatCell icon="checkmark-circle-outline" value={String(wins)} caption={am ? 'ትርፋማ ግብይቶች' : 'Winning trades'} onPress={() => router.push({ pathname: '/portfolio', params: { view: 'winners' } })} divided />
              <StatCell icon="layers-outline" value={String(wallet.positions.length)} caption={am ? 'ክፍት ግብይቶች' : 'Open trades'} onPress={() => setTrades('Open')} divided />
            </View>
          </ScrollView>
          <View style={{ flexDirection: 'row', justifyContent: 'center', borderTopColor: c.line, borderTopWidth: 1 }}>
            {[0, 1].map(index => <Pressable key={index} accessibilityRole="button" accessibilityLabel={am ? `የመገለጫ ስታቲስቲክስ ገጽ ${index + 1}` : `Profile statistics page ${index + 1}`} accessibilityState={{ selected: page === index }}
              onPress={() => { selectedPage.current = index; carousel.current?.scrollTo({ x: index * cardWidth, animated: motionAllowed }); setPage(index); }}
              style={{ flex: 1, minHeight: 48, padding: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: page === index ? '#EDF7DB' : 'white' }}>
              <Label bold={page === index} size={12} style={{ textAlign: 'center' }}>{page === index ? '✓ ' : ''}{index === 0 ? (am ? 'አጠቃላይ እይታ' : 'Overview') : (am ? 'እንቅስቃሴ' : 'Activity')}</Label>
            </Pressable>)}
          </View>
        </View>
        {practiceReminder === true && <PracticeReminder />}
        <Pressable accessibilityRole="button" onPress={() => router.push('/learn')} style={({ pressed }) => [styles.informationCard, { gap: 12, opacity: pressed ? 0.7 : 1 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name="school-outline" size={22} />
            <Label bold size={15} style={{ flex: 1 }}>{am ? 'የትምህርት ሂደት' : 'Learning progress'}</Label>
            <Label bold>{complete}/{lessons.length}</Label>
          </View>
          <View style={{ height: 8, backgroundColor: '#E9EEE4', borderRadius: 4 }}>
            <View style={{ height: 8, width: `${100 * complete / Math.max(1, lessons.length)}%`, backgroundColor: '#18754D', borderRadius: 4 }} />
          </View>
          <Label size={13} bold color="#18754D">{!complete ? (am ? 'ትምህርት 1 ይጀምሩ' : 'Start lesson 1') : complete === lessons.length ? (am ? 'ትምህርቶችን ይከልሱ' : 'Review lessons') : (am ? 'መማርዎን ይቀጥሉ' : 'Continue learning')} →</Label>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የPipWise Pro ቅድመ እይታ' : 'Preview PipWise Pro'}
          accessibilityHint={am ? 'ሳምንታዊ ግምገማዎን በነጻ ይመልከቱ' : 'See your weekly review for free'}
          onPress={() => router.push('/pro')} style={({ pressed }) => [styles.brokerBanner, { backgroundColor: c.charcoal, borderColor: c.charcoal, opacity: pressed ? 0.8 : 1 }]}>
          <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C8F169' }}>
            <Icon name="stats-chart" size={22} color={c.charcoal} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Label bold size={15} color="white">{am ? 'የPipWise Pro ቅድመ እይታ' : 'Preview PipWise Pro'}</Label>
            <Label size={12} color="#D4DFD7">{am ? 'ሳምንታዊ ግምገማዎን በነጻ ይመልከቱ።' : 'See your weekly review for free.'}</Label>
          </View>
          <Icon name="chevron-forward" size={20} color="#C8F169" />
        </Pressable>
        {!!storageError && <View accessibilityRole="alert"><Label size={12} color={c.red}>{storageError}</Label></View>}
        <View style={styles.informationCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}><Label bold size={18} color={c.ink}>{session ? (am ? 'የመለያ መረጃ' : 'Account information') : (am ? 'የልምምድ መገለጫ' : 'Practice profile')}</Label><Pressable accessibilityRole="button" accessibilityLabel={am ? 'የመገለጫ መረጃን ያስተካክሉ' : 'Edit profile information'} onPress={openEditor} style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Label bold size={12} color={c.blue}>{am ? 'አስተካክል' : 'Edit'}</Label></Pressable></View>
          <InformationRow label={am ? 'ስም' : 'Name'} value={identity.editableName || (am ? 'ስምዎን ያክሉ' : 'Add your name')} />
          <InformationRow label={am ? 'ኢሜይል' : 'Email'} value={identity.email || (am ? 'ልምምድ · ከመለያ ጋር አልተገናኘም' : 'Demo mode · no linked account')} />
          {!!session && <>
            <InformationRow label={am ? 'አገር ወይም ክልል' : 'Country or region'} value={detailsLoading ? 'Loading account details…' : detailsError ? 'Unavailable' : registrationCountry(contactDetails?.countryCode || '')?.name || 'Not set'} />
            <InformationRow label={am ? 'ስልክ ቁጥር' : 'Phone number'} value={detailsLoading ? 'Loading…' : detailsError ? 'Unavailable' : contactDetails?.phoneNumber || 'Not added'} />
            {!!contactDetails?.phoneNumber && <Label size={11} color={c.muted}>Contact only · not verified by SMS</Label>}
            {!!(detailsError || accountDetailsError) && <View accessibilityRole="alert" style={{ gap: 4 }}><Label size={12} color={c.red}>{detailsError || accountDetailsError}</Label><Pressable accessibilityRole="button" accessibilityLabel={am ? 'መረጃውን እንደገና ያምጡ' : 'Retry account details'} disabled={detailsLoading} onPress={() => { void retryAccountDetails(); setDetailsAttempt(value => value + 1); }} style={{ minHeight: 48, justifyContent: 'center' }}><Label bold size={12} color={c.blue}>{am ? 'መረጃውን እንደገና ያምጡ' : 'Retry account details'}</Label></Pressable></View>}
          </>}
          <View style={{ height: 1, backgroundColor: c.line, marginVertical: 2 }} />
          <Label bold size={13} color={c.ink}>{am ? 'የትምህርት ምርጫዎች' : 'Learning preferences'}</Label>
          <Label size={11} color={c.muted}>{am ? 'በዚህ መሣሪያ ላይ ተቀምጠዋል። በቅንብሮች ውስጥ ይቀይሩ።' : 'Saved on this device. Update these in Settings.'}</Label>
          <InformationRow label={am ? 'ልምድ' : 'Experience'} value={t(preferences.experience) || (am ? 'አልተመረጠም' : 'Not set')} />
          <InformationRow label={am ? 'ግብ' : 'Goal'} value={t(preferences.goal) || (am ? 'አልተመረጠም' : 'Not set')} />
          <InformationRow label={am ? 'ገበያዎች' : 'Markets'} value={preferences.markets.map(t).join(', ') || (am ? 'አልተመረጠም' : 'Not set')} />
          <InformationRow label={am ? 'ቋንቋ' : 'Language'} value={languageInfo(language).nativeName} />
          <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የትምህርት ምርጫዎችን ያስተካክሉ' : 'Edit learning preferences in settings'} onPress={() => router.push('/settings')} style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Label bold size={12} color={c.blue}>{am ? 'ምርጫዎችን ያስተካክሉ →' : 'Manage preferences →'}</Label></Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የግራፍ አሰልጣኝን ይክፈቱ' : 'Open Chart coach'} onPress={() => router.push('/chart-coach')} style={({ pressed }) => [styles.brokerBanner, { backgroundColor: '#EAF5EC', borderColor: '#CDE3D2', opacity: pressed ? 0.7 : 1 }]}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: '#D8ECD9', alignItems: 'center', justifyContent: 'center' }}><Icon name="scan-outline" size={25} color="#2C5837" /></View>
          <View style={{ flex: 1, gap: 4 }}><Label bold size={15} color={c.ink}>{am ? 'የግራፍ አሰልጣኝ' : 'Chart coach'}</Label><Label size={11} color={c.muted}>{am ? 'የሻማ ግራፍ ፋይሎችን ያጥኑ እና ጥያቄዎችን ያዘጋጁ።' : 'Study candle files and prepare your own chart questions.'}</Label></View>
          <Icon name="chevron-forward" size={21} color="#527B5E" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የደላላ ማነጻጸሪያ መመሪያ' : 'Explore the broker comparison guide'} onPress={() => setBrokerGuide(true)} style={({ pressed }) => [styles.brokerBanner, { opacity: pressed ? 0.7 : 1 }]}>
          <View style={{ width: 76, height: 38, flexDirection: 'row', alignItems: 'center' }}>
            {([{ icon: 'swap-horizontal-outline', color: '#70EDAB' }, { icon: 'flash-outline', color: '#D3F94B' }, { icon: 'shield-checkmark-outline', color: '#FFFFFF' }] as const).map((badge, index) => <View key={badge.icon} style={{ position: 'absolute', left: index * 22, width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: badge.color, alignItems: 'center', justifyContent: 'center' }}><Icon name={badge.icon} size={18} color={c.ink} /></View>)}
          </View>
          <View style={{ flex: 1, gap: 4 }}><Text style={{ fontFamily: fonts.extraBold, color: c.ink, fontSize: 14 }}>{am ? 'ደላላዎችን ማወዳደር' : 'Find your broker fit'}</Text><Text style={{ fontFamily: fonts.medium, color: c.muted, fontSize: 11, lineHeight: 17 }}>{am ? 'ደላላ ከመምረጥዎ በፊት ማነጻጸር ያለብዎትን ይወቁ።' : 'Know what to compare before you choose a broker.'}</Text></View>
          <Icon name="chevron-forward" size={22} color="#BFC8D2" />
        </Pressable>
        <View style={styles.tradesCard}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ fontFamily: fonts.extraBold, color: c.ink, fontSize: 18 }}>{am ? 'ግብይቶቼ' : 'My trades'}</Text>
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 3, backgroundColor: '#E9EDF3', borderRadius: 24 }}>
              {(['Open', 'Closed'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityLabel={am ? (value === 'Open' ? 'ክፍት ግብይቶች' : 'የተዘጉ ግብይቶች') : `${value} trades`} accessibilityState={{ selected: trades === value }} onPress={() => setTrades(value)} style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: width < 360 ? 11 : 15, justifyContent: 'center', borderRadius: 20, backgroundColor: trades === value ? '#FFFFFF' : 'transparent', opacity: pressed ? 0.7 : 1 })}><Text style={{ fontFamily: fonts.bold, color: trades === value ? c.ink : '#5D6877', fontSize: 12 }}>{am ? (value === 'Open' ? 'ክፍት' : 'የተዘጉ') : value}</Text></Pressable>)}
            </View>
          </View>
          {!positions.length ? <View style={{ minHeight: 94, justifyContent: 'center', alignItems: 'center', paddingTop: 18, gap: 3 }}>
            <Text style={{ fontFamily: fonts.medium, color: c.muted, fontSize: 12, textAlign: 'center' }}>{am ? (trades === 'Open' ? 'ክፍት ግብይት የለም' : 'የተዘጋ ግብይት የለም') : `No ${trades.toLowerCase()} trades yet`}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={am ? 'አዲስ የልምምድ ግብይት ይክፈቱ' : 'Open a new practice trade'} onPress={() => router.push({ pathname: '/(tabs)/practice', params: { mode: 'sample' } })} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Text style={{ fontFamily: fonts.semibold, color: '#18754D', textDecorationLine: 'underline', fontSize: 13 }}>{am ? 'ልምምድ ይጀምሩ' : 'Open practice'}</Text></Pressable>
          </View> : <View style={{ paddingTop: 18, gap: 12 }}>{positions.slice(0, 5).map(position => <ProfileTrade key={position.id} position={position} closed={trades === 'Closed'} quote={position.pricingSource === 'moving-demo-v1' ? quotes[position.symbol] : undefined} quotesReady={demoQuotesReady} />)}<Pressable accessibilityRole="button" accessibilityLabel={am ? 'ፖርትፎሊዮና ውጤትን ይመልከቱ' : 'View portfolio and performance'} onPress={() => openTradeList(trades === 'Closed')} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', alignItems: 'center', opacity: pressed ? 0.6 : 1 })}><Text style={{ fontFamily: fonts.bold, fontSize: 12, color: c.blue }}>{am ? 'ሙሉ ፖርትፎሊዮውን ይመልከቱ →' : 'View full portfolio →'}</Text></Pressable></View>}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, gap: 10 }}><Text style={{ color: c.muted, fontFamily: fonts.medium, fontSize: 10, flex: 1 }}>{am ? 'ምናባዊ ገንዘብ · የልምምድ ዋጋዎች' : 'Practice money · Simulated market quotes'}</Text><Pressable accessibilityRole="button" accessibilityLabel={am ? 'የመገለጫ ቅንብሮችን ይክፈቱ' : 'Open profile settings'} onPress={() => router.push('/settings')} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Text style={{ fontFamily: fonts.bold, color: c.blue, fontSize: 11 }}>{am ? 'ቅንብሮች' : 'Settings'}</Text></Pressable></View>
      </View>
    </ScrollView>
    {bodyAtTop && <Pressable accessibilityRole="button" accessibilityLabel={am ? 'ወደ መገለጫው መጀመሪያ ይመለሱ' : 'Scroll profile to top'} onPress={() => scroll.current?.scrollTo({ y: 0, animated: motionAllowed })} style={({ pressed }) => ({ position: 'absolute', right: insets.right + 16, bottom: floatingFooterBottom({ ...clearance, gap: wide ? 20 : 10 }), width: 48, height: 48, borderRadius: 24, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1, borderWidth: 2, borderColor: '#FFFFFF' })}><Icon name="arrow-up" size={21} color="#FFFFFF" /></Pressable>}
    <Sheet visible={editor} title={am ? 'መገለጫዎን ያስተካክሉ' : 'Edit your profile'} onClose={() => { if (!submitting.current) setEditor(false); }}>
      <View style={{ alignItems: 'center', paddingVertical: 8 }}><AvatarPortrait avatar={draftAvatar} size={100} /></View>
      <AppInput label={am ? 'ሙሉ ስም' : 'Full name'} value={draftName} onChangeText={setDraftName} maxLength={profileNameMaxLength} autoCapitalize="words" autoComplete="name" textContentType="name" autoCorrect={false} editable={!saving} placeholder={am ? 'ስምዎ' : 'Your name'} onSubmitEditing={() => { void saveProfile(); }} returnKeyType="done" />
      {!!session && <RegistrationFields countryCode={draftCountryCode} phoneNumber={draftPhoneNumber} onCountryChange={value => { contactDraftTouched.current = true; setDraftCountryCode(value); }} onPhoneChange={value => { contactDraftTouched.current = true; setDraftPhoneNumber(value); }} required={false} disabled={saving || !contactEditable} />}
      {!!session && !contactEditable && <View accessibilityRole="alert" style={{ gap: 6 }}><Label size={12} color={c.muted}>{detailsLoading ? 'Loading your country and phone details… You can still update your name and avatar.' : 'Your contact details could not be loaded. You can still update your name and avatar; your saved country and phone will be preserved.'}</Label>{!!detailsError && <AppButton label="Retry loading contact details" variant="secondary" disabled={saving} onPress={() => setDetailsAttempt(value => value + 1)} />}</View>}
      <Label muted size={11}>{session ? 'Your name, country and optional phone are saved to your account. Your avatar is saved on this device.' : 'Your demo profile is saved on this device.'}</Label>
      <Label bold size={13}>{am ? 'የመገለጫ ምስል ይምረጡ' : 'Choose an avatar'}</Label>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>{(['trader', 'bull', 'owl'] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value} avatar`} accessibilityState={{ checked: draftAvatar === value, disabled: saving }} disabled={saving} onPress={() => setDraftAvatar(value)} style={{ borderWidth: 2, borderColor: draftAvatar === value ? c.blue : 'transparent', borderRadius: 44, padding: 4, opacity: saving ? 0.5 : 1 }}><AvatarPortrait avatar={value} size={66} /></Pressable>)}</View>
      {!!saveError && <View accessibilityRole="alert"><Label color={c.red} size={12}>{saveError}</Label></View>}
      <AppButton label={saving ? (am ? 'እየተቀመጠ ነው…' : 'Saving profile…') : (am ? 'መገለጫዬን አስቀምጥ' : 'Save profile')} busy={saving} disabled={saving} onPress={() => { void saveProfile(); }} />
    </Sheet>
    <Sheet visible={brokerGuide} title={am ? 'ደላላዎችን ማወዳደር' : 'Find your broker fit'} onClose={() => setBrokerGuide(false)}>
      <Label muted>Use these questions when comparing services available in your country. This guide does not recommend or match you with a broker.</Label>
      {[['Account access', 'Which products, account types and demo tools are available where you live?'], ['Costs to compare', 'Review spreads, commissions, currency conversion, inactivity charges and withdrawal fees.'], ['Your practice routine', 'Try the platform’s charting and order controls in a demo account before committing funds.']].map(([title, detail]) => <View key={title} style={{ gap: 6, padding: 16, borderRadius: 18, backgroundColor: '#F1F5FA' }}><Label bold color={c.ink}>{title}</Label><Label muted size={12}>{detail}</Label></View>)}
      <AppButton label={am ? 'ልምምድዎን ይቀጥሉ' : 'Keep practicing'} onPress={() => { setBrokerGuide(false); router.push({ pathname: '/(tabs)/practice', params: { mode: 'sample' } }); }} />
    </Sheet>
  </View>;
}

function StatCell({ icon, value, caption, action, onPress, divided = false }: {
  icon: React.ComponentProps<typeof Icon>['name']; value?: string; caption: string; action?: string; onPress: () => void; divided?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${caption}${value ? ` ${value}` : ''}`} onPress={onPress} style={({ pressed }) => ({ flex: 1, minWidth: 0, paddingHorizontal: 8, alignItems: 'center', gap: 6, minHeight: 80, borderLeftWidth: divided ? 1 : 0, borderColor: '#E8ECF0', opacity: pressed ? 0.65 : 1 })}>
    <Icon name={icon} size={21} color={c.ink} />
    {action ? <View style={{ backgroundColor: c.blue, paddingVertical: 3, paddingHorizontal: 13, borderRadius: 15, marginTop: 3 }}><Text style={{ color: '#FFFFFF', fontFamily: fonts.extraBold, fontSize: 11 }}>{action}</Text></View> : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: c.ink, fontFamily: fonts.extraBold, fontSize: 20, marginTop: 2 }}>{value}</Text>}
    <Text numberOfLines={2} style={{ color: c.muted, fontFamily: /[\u1200-\u139f]/.test(caption) ? fonts.ethiopic : fonts.semibold, fontSize: 11, textAlign: 'center' }}>{caption}</Text>
  </Pressable>;
}

function openTradeList(closed: boolean) {
  router.push(closed ? { pathname: '/portfolio', params: { view: 'history' } } : '/portfolio');
}

function ProfileTrade({ position, closed, quote, quotesReady }: { position: Position; closed: boolean; quote?: number; quotesReady: boolean }) {
  const result = closed ? position.pnl ?? null : pnl(position, quote);
  return <Pressable accessibilityRole="button" accessibilityLabel={`View ${position.symbol} ${position.direction} trade`} onPress={() => openTradeList(closed)} style={({ pressed }) => ({ paddingVertical: 10, borderTopWidth: 1, borderColor: '#EBEFF4', flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.65 : 1 })}>
    <View style={{ width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: position.direction === 'buy' ? '#E5F7EC' : '#FDEBEC' }}><Icon name={position.direction === 'buy' ? 'arrow-up' : 'arrow-down'} color={position.direction === 'buy' ? c.green : c.red} size={16} /></View>
    <View style={{ flex: 1 }}><Text style={{ fontFamily: fonts.bold, color: c.ink, fontSize: 12 }}>{position.symbol}</Text><Text style={{ color: c.muted, fontFamily: fonts.medium, fontSize: 10 }}>{position.direction.toUpperCase()} · {position.quantity} units</Text></View>
    <View style={{ alignItems: 'flex-end' }}><Text style={{ color: result === null ? c.muted : result < 0 ? c.red : c.green, fontFamily: fonts.bold, fontSize: 12 }}>{!closed && !quotesReady ? '…' : result === null ? 'Price unavailable' : `${result > 0 ? '+' : result < 0 ? '−' : ''}${money(Math.abs(result))}`}</Text><Text style={{ color: c.muted, fontFamily: fonts.medium, fontSize: 9 }}>{closed ? 'NET RESULT' : 'OPEN P&L'}</Text></View>
  </Pressable>;
}

function InformationRow({ label, value }: { label: string; value: string }) {
  return <View style={{ gap: 4 }}><Label size={11} color={c.muted}>{label}</Label><Text selectable style={{ fontSize: 13, fontFamily: /[\u1200-\u139f]/.test(value) ? fonts.ethiopic : fonts.medium, color: c.ink }}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  heroButton: { minHeight: 48, paddingHorizontal: 16, gap: 8, flexDirection: 'row', borderRadius: 24, borderWidth: 1, borderColor: `${c.mint}40`, backgroundColor: `${c.mint}0F`, alignItems: 'center', justifyContent: 'center' },
  editBadge: { position: 'absolute', bottom: 0, right: -3, width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: c.charcoal, backgroundColor: '#C8F169', alignItems: 'center', justifyContent: 'center' },
  statsCard: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingTop: 16, shadowColor: '#213B67', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.08, shadowRadius: 20, elevation: 4, overflow: 'hidden' },
  statPage: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 7, paddingBottom: 12 },
  brokerBanner: { minHeight: 84, borderRadius: 21, borderWidth: 1, borderColor: c.line, backgroundColor: '#F5F7FB', paddingHorizontal: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tradesCard: { borderWidth: 1, borderColor: c.line, borderRadius: 24, backgroundColor: '#FFFFFF', padding: 18 },
  informationCard: { borderWidth: 1, borderColor: c.line, borderRadius: 24, backgroundColor: '#FFFFFF', padding: 18, gap: 14 },
});
