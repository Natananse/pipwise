import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Purchases, { PurchasesPackage } from 'react-native-purchases';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenSystemBars } from '../components/ScreenSystemBars';
import { contentBottomPadding } from '../lib/navigation';
import { responsiveLayout } from '../lib/responsiveLayout';
import { AppButton, Icon, Label, Sheet } from '../components/design';
import { ProIllustration } from '../components/ProIllustration';
import { referenceColors as c } from '../components/reference';
import { useSession } from '../lib/session';
import { fonts, ThemeSurface } from '../lib/theme';

type BillingCycle = 'yearly' | 'monthly';
type Packages = Partial<Record<BillingCycle, PurchasesPackage>>;
type InfoSheet = 'terms' | null;

async function storePackages(): Promise<Packages> {
  if (Platform.OS === 'web' || !(await Purchases.isConfigured())) return {};
  const { current } = await Purchases.getOfferings();
  const priced = (item?: PurchasesPackage | null) =>
    item?.identifier && item.product?.priceString?.trim() ? item : undefined;
  return {
    yearly: priced(current?.annual),
    monthly: priced(current?.monthly),
  };
}

const freeFeatures = [
  { title: 'Lessons and learning progress', detail: 'Study market concepts and save your progress on this device' },
  { title: 'Virtual trading practice', detail: 'Use simulated quotes and virtual funds, then review your portfolio' },
  { title: 'Chart coach studies', detail: 'On-device candle studies and manual ChatGPT prompts' },
];

export default function Paywall() {
  const { session } = useSession();
  return <ThemeSurface tone="light"><ProScreen key={session?.user.id ?? 'demo'} /></ThemeSurface>;
}

function ProScreen() {
  const compact = responsiveLayout(useWindowDimensions()).compactHeight;
  const { plan, ready, session, authConfigured, leaveDemo, refreshPlan, preparePurchases } = useSession();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<BillingCycle>('yearly');
  const [packages, setPackages] = useState<Packages>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const [linkRestore, setLinkRestore] = useState(false);
  const [message, setMessage] = useState('');
  const [info, setInfo] = useState<InfoSheet>(null);
  const canOffer = ready && authConfigured && plan === 'free' && Platform.OS !== 'web';
  const currentPackage = canOffer && !loading ? packages[selected] : undefined;

  useEffect(() => {
    if (!canOffer) return;
    let active = true;
    void storePackages().then(next => {
      if (!active) return;
      setPackages(next);
      if (!next.yearly && next.monthly) setSelected('monthly');
    }).catch(() => {
      if (active) setMessage('Store plans could not be loaded. Free lessons and practice remain available.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canOffer]);

  const openSignIn = async () => {
    if (working.current || !authConfigured) return;
    working.current = true;
    setBusy(true); setMessage('');
    try { await leaveDemo(); router.push('/auth'); }
    catch { setMessage('Sign-in could not be opened. Please try again.'); }
    finally { working.current = false; setBusy(false); }
  };
  const purchase = async () => {
    if (working.current) return;
    if (!currentPackage) { router.replace('/practice'); return; }
    if (!session) { await openSignIn(); return; }
    working.current = true;
    setBusy(true);
    setMessage('');
    try {
      await preparePurchases();
      const { customerInfo } = await Purchases.purchasePackage(currentPackage);
      await refreshPlan();
      setMessage(customerInfo.entitlements.active.pro || customerInfo.entitlements.active.elite
        ? 'Your membership is active.'
        : 'Your purchase was received. If access is still pending, use Restore to check again.');
    } catch (error) {
      if (!(typeof error === 'object' && error !== null && 'userCancelled' in error && error.userCancelled))
        setMessage('The purchase could not be completed. Check your store connection and try again.');
    } finally { working.current = false; setBusy(false); }
  };
  const restore = async () => {
    if (working.current) return;
    working.current = true;
    setLinkRestore(false);
    setBusy(true);
    setMessage('');
    try {
      if (Platform.OS === 'web' || !authConfigured || !(await Purchases.isConfigured())) {
        setMessage('Restore is available in the mobile app when store purchases are connected. Your practice tools remain available.');
        return;
      }
      if (!session) {
        setLinkRestore(true);
        setMessage('Sign in before restoring purchases so your subscription is linked to your PipWise account.');
        return;
      }
      await preparePurchases();
      const customerInfo = await Purchases.restorePurchases();
      await refreshPlan();
      setMessage(customerInfo.entitlements.active.pro || customerInfo.entitlements.active.elite
        ? 'Your subscription has been restored.'
        : 'No active subscription was found for this store account.');
    } catch { setMessage('Your purchases could not be restored. Please try again with the store account used to subscribe.'); }
    finally { working.current = false; setBusy(false); }
  };
  const price = (cycle: BillingCycle) => packages[cycle]?.product.priceString;
  const monthlyEquivalent = packages.yearly?.product.pricePerMonthString;

  return <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'left', 'right']}>
    <ScreenSystemBars style="dark" backgroundColor="#FFFFFF" />
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingBottom: contentBottomPadding({ bottomInset: insets.bottom, wide: false, tabRoute: false, contentGap: 45 }) }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to profile" onPress={() => router.replace('/profile')} style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, opacity: pressed ? 0.6 : 1 })}><Icon name="close" color={c.ink} size={22} /></Pressable>
        <Label bold size={13} color={c.ink}>PIPWISE MEMBERSHIP</Label>
        <View style={{ width: 42 }} />
      </View>
      {!!currentPackage && <ProIllustration height={compact ? 140 : 220} />}
      <View style={{ paddingHorizontal: 22, gap: 25 }}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Label size={26} bold color={c.ink} style={{ textAlign: 'center', fontFamily: fonts.extraBold, marginTop: 16 }}>{plan === 'free' ? 'Your free practice tools' : `Your ${plan === 'elite' ? 'Elite' : 'Pro'} membership`}</Label>
        </View>
        <View style={{ gap: 18, paddingHorizontal: 2 }}>
          {freeFeatures.map(feature => <View key={feature.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ backgroundColor: '#E3F7EA', width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}><Icon name="checkmark" color={c.green} size={19} /></View><View style={{ flex: 1, gap: 3 }}><Label size={14} color={c.ink}>{feature.title}</Label><Label size={10} color={c.muted}>{feature.detail}</Label></View></View>)}
        </View>
        <AppButton label="Open free Chart coach" icon="scan-outline" variant="secondary" onPress={() => router.push('/chart-coach')} />
        <AppButton label="Open free lessons" icon="book-outline" variant="secondary" onPress={() => router.push('/learn')} />
        {canOffer && loading ? <View style={{ padding: 16, alignItems: 'center', gap: 10 }}><ActivityIndicator color={c.blue} /><Label muted size={12}>Checking available plans…</Label></View> : !currentPackage ? plan === 'free' && <Label muted size={13}>Subscriptions are currently unavailable. Free practice and lessons are available.</Label> : <View accessibilityRole="radiogroup" accessibilityLabel="Available plans" style={{ gap: 15 }}>
          {(['yearly', 'monthly'] as const).filter(cycle => packages[cycle]).map(cycle => <Pressable key={cycle} accessibilityRole="radio" accessibilityState={{ checked: selected === cycle, disabled: busy }} disabled={busy} onPress={() => setSelected(cycle)} style={({ pressed }) => ({ minHeight: 105, padding: 18, borderRadius: 25, borderWidth: selected === cycle ? 2 : 1.5, borderColor: selected === cycle ? c.blue : '#E1E6EC', backgroundColor: selected === cycle ? '#ECF3FE' : '#FFFFFF', gap: 5, opacity: pressed ? 0.75 : 1 })}>
            {cycle === 'yearly' && <View style={{ position: 'absolute', right: 18, top: -12, backgroundColor: c.blue, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 }}><Label bold size={10} color="#FFFFFF">YEARLY PLAN</Label></View>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 13, alignItems: 'center' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: c.blue, alignItems: 'center', justifyContent: 'center' }}>{selected === cycle && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.blue }} />}</View>
              <View style={{ flex: 1, gap: 5 }}><Label bold size={18} color={c.ink}>{cycle === 'yearly' ? 'Yearly' : 'Monthly'}</Label><Label size={10} color={c.muted}>{cycle === 'yearly' ? monthlyEquivalent ? `≈ ${monthlyEquivalent}/month · billed yearly` : 'Billed once each year' : 'Billed monthly · cancel renewal anytime'}</Label></View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}><Label bold size={20} color={c.ink}>{price(cycle)}</Label><Label size={10} color={c.muted}>{cycle === 'yearly' ? '/ year' : '/ month'}</Label></View>
            </View>
          </Pressable>)}
        </View>}
        {!!message && <View accessibilityRole="alert" style={{ padding: 16, backgroundColor: c.bg, borderRadius: 16 }}><Label size={12} color={c.ink}>{message}</Label></View>}
        {!session && linkRestore && <AppButton label="Sign in to link purchases" variant="secondary" disabled={busy} onPress={() => { void openSignIn(); }} />}
        <View style={{ gap: 13 }}>
          <Pressable key={currentPackage?.identifier ?? 'practice'} accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => { void purchase(); }} style={({ pressed }) => ({ minHeight: 61, padding: 14, borderRadius: 24, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : pressed ? 0.8 : 1 })}>{busy ? <ActivityIndicator color="#FFFFFF" /> : <Label bold size={18} color="#FFFFFF">{plan !== 'free' ? 'Continue practicing' : currentPackage ? session ? 'Start now' : 'Sign in to subscribe' : 'Continue free practice'}</Label>}</Pressable>
          {currentPackage && <Label size={11} color={c.muted} style={{ textAlign: 'center' }}>{`${selected === 'yearly' ? 'Annual' : 'Monthly'} subscription · ${price(selected)} per ${selected === 'yearly' ? 'year' : 'month'}. Renews automatically until canceled in your store account.`}</Label>}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 18 }}>
          {['Restore', 'Terms', 'Privacy'].map(title => <Pressable key={title} accessibilityRole="button"
            accessibilityLabel={title === 'Restore' ? 'Restore purchases' : title} disabled={busy}
            onPress={() => {
              if (title === 'Restore') void restore();
              else if (title === 'Terms') setInfo('terms');
              else router.push('/privacy-policy');
            }}
            style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 6, opacity: pressed || busy ? 0.5 : 1 })}>
            <Label size={12} color={c.muted}>{title}</Label>
          </Pressable>)}
        </View>
      </View>
    </ScrollView>
    <Sheet visible={info === 'terms'} onClose={() => setInfo(null)} title="Subscription information">
      <Label>PipWise provides educational lessons, virtual trading and chart studies. It does not execute brokerage trades, accept deposits, or guarantee returns.</Label>
      <Label muted>If a store subscription is available, its displayed price and billing period apply. Subscriptions renew automatically unless canceled through your store account. Review the store confirmation before purchasing and use Restore to reconnect an existing entitlement.</Label>
      <Label muted>Free lessons, simulator and local chart studies remain available without a subscription. Deleting your PipWise account does not cancel store renewal. Your privacy choices and account deletion instructions are available in the privacy policy.</Label>
      <AppButton label="Read privacy policy" variant="secondary" onPress={() => { setInfo(null); router.push('/privacy-policy'); }} />
    </Sheet>
  </SafeAreaView>;
}
