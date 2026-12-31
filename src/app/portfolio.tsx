import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TradeJournal } from '../components/TradeJournal';
import { EquityCurve } from '../components/EquityCurve';
import { SegmentedControl } from '../components/SegmentedControl';
import { ScreenSystemBars } from '../components/ScreenSystemBars';
import { AppButton, Chip, EmptyState, ErrorState, GlassCard, Icon, Label, LoadingState, PracticeLabel, Row, Sheet, WorkspaceHeader } from '../components/design';
import { closedTradeAnalytics, portfolioAnalytics } from '../lib/analytics';
import { assets, money, usdNotional } from '../lib/market';
import { contentBottomPadding, navigationLayout } from '../lib/navigation';
import { fitChartHeight, responsiveLayout } from '../lib/responsiveLayout';
import { exitBreakdown, initialWallet, pnl, Position, reservedMargin } from '../lib/simulator';
import { automaticRule, exitLabel, marginRule, positionSize } from '../lib/tradeLabels';
import { fonts, useTheme } from '../lib/theme';
import { useWorkspace } from '../lib/workspace';
import { useDemoMarket } from '../lib/demoMarketProvider';

const sectionsAm = { 'Open positions': 'ክፍት ግብይቶች', 'Trade history': 'የግብይት ታሪክ', Journal: 'ማስታወሻ' };
const filtersAm: Record<string, string> = { 'All trades': 'ሁሉም ግብይቶች', Winners: 'ትርፍ', Losers: 'ኪሳራ', Breakeven: 'እኩል' };
const signedMoney = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${money(Math.abs(value))}`;
const optionalMoney = (value: number | null) => value === null ? '—' : signedMoney(value);

export default function Portfolio() {
  return <AnalyticsDashboard />;
}

function AnalyticsDashboard() {
  const { wallet, loaded, storageError, automaticExitPending, retrySave, close, language } = useWorkspace();
  const focused = useIsFocused();
  const am = language === 'am';
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layout = responsiveLayout({ width, height, insets });
  const wide = width > navigationLayout.wideBreakpoint;
  const { view, section: requested } = useLocalSearchParams<{ view?: string; section?: string }>();
  const [section, setSection] = useState(requested === 'journal' || view === 'journal' ? 'Journal' : view === 'history' || view === 'winners' ? 'Trade history' : 'Open positions');
  const { quotes, ready: pricesReady, storageError: priceError } = useDemoMarket({ active: section !== 'Journal', observe: section !== 'Journal' });
  const content = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const selectReview = (id: string | null) => {
    setReviewId(id);
    setSection('Journal');
    content.current?.scrollTo({ y: 0, animated: false });
  };
  const [filter, setFilter] = useState(view === 'winners' ? 'Winners' : 'All trades');
  const [limit, setLimit] = useState(10);
  const [closing, setClosing] = useState<Position | null>(null);
  const [closeError, setCloseError] = useState('');
  const closePending = useRef(false);
  const [saving, setSaving] = useState(false);
  const closedStats = useMemo(() => closedTradeAnalytics(wallet.history), [wallet.history]);
  const stats = portfolioAnalytics(wallet, quotes, closedStats);
  const closeAsset = assets.find(item => item.symbol === closing?.symbol);
  const exit = closing?.pricingSource === 'moving-demo-v1' ? quotes[closing.symbol] : closeAsset?.price;
  const preview = closing && exit && Number.isFinite(exit) && exit > 0 ? exitBreakdown(closing, exit) : null;
  const canConfirm = !automaticExitPending && !!preview && pricesReady && focused && section === 'Open positions';
  const review = useMemo(() => closing && canConfirm ? { position: closing } : null, [closing, canConfirm]);
  const approval = useRef<typeof review>(null);
  if (closing && !saving && (automaticExitPending || !focused || section !== 'Open positions' || !wallet.positions.some(p => p.id === closing.id))) {
    setClosing(null);
  }
  // The same position can be reviewed more than once. Each sheet owns one
  // approval, so callbacks queued before dismissal cannot close a later review.
  useLayoutEffect(() => {
    if (!closing || saving) return;
    approval.current = review;
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active' && !closePending.current) {
        approval.current = null;
        setClosing(null);
      }
    });
    return () => {
      subscription.remove();
      approval.current = null;
    };
  }, [closing, saving, review]);
  const dismissClose = () => {
    if (closePending.current) return;
    approval.current = null;
    setClosing(null);
  };
  const confirmClose = async () => {
    if (!closing || !review || closePending.current || approval.current !== review) return;
    if (AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
    closePending.current = true;
    setSaving(true);
    setCloseError('');
    try {
      const result = await close(closing.id);
      approval.current = null;
      setClosing(null);
      selectReview(result?.id ?? closing.id);
    } catch (error) {
      setCloseError(am ? 'ግብይቱን መዝጋት አልተቻለም። እንደገና ይሞክሩ።' : error instanceof Error ? error.message : 'Could not close this position.');
    } finally {
      closePending.current = false;
      setSaving(false);
    }
  };
  const history = useMemo(() => [...stats.chronological].reverse().filter(p =>
    filter === 'Winners' ? (p.pnl ?? 0) > 0 : filter === 'Losers' ? (p.pnl ?? 0) < 0 : filter === 'Breakeven' ? (p.pnl ?? 0) === 0 : true), [stats.chronological, filter]);
  const positions = section === 'Open positions' ? wallet.positions : history;
  const gain = stats.equity === null ? null : stats.equity - initialWallet.cash;
  const metrics = [
    { label: (am ? 'የተጣራ ትርፍና ኪሳራ' : 'Realized P&L'), value: signedMoney(stats.realized), detail: (am ? 'የተዘጉ ግብይቶች · ከክፍያ በኋላ' : 'Closed trades · after fees'), color: stats.realized < 0 ? colors.down : colors.up },
    { label: (am ? 'የክፍት ግብይቶች ትርፍና ኪሳራ' : 'Open P&L'), value: stats.unrealized === null ? '—' : signedMoney(stats.unrealized), detail: (am ? `${wallet.positions.length} ክፍት ግብይቶች · ከክፍያ በፊት` : `${wallet.positions.length} open positions · before fees`), color: stats.unrealized === null ? colors.sub : stats.unrealized < 0 ? colors.down : colors.up },
    { label: (am ? 'የትርፍ ግብይቶች መቶኛ' : 'Win rate'), value: stats.winRate === null ? '—' : `${stats.winRate.toFixed(1)}%`, detail: (am ? `ከ${wallet.history.length} የተዘጉ ግብይቶች ${stats.wins} ትርፋማ` : `${stats.wins} wins / ${wallet.history.length} closed trades`), color: colors.text },
    { label: (am ? 'የትርፍና ኪሳራ ጥምርታ' : 'Profit factor'), value: stats.profitFactor === null ? '—' : stats.profitFactor.toFixed(2), detail: stats.grossLoss ? (am ? 'ጠቅላላ ትርፍ / ጠቅላላ ኪሳራ' : 'Gross profit / gross loss') : (am ? 'የኪሳራ ግብይት አልተመዘገበም' : 'Needs a losing trade'), color: colors.text },
  ];
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScreenSystemBars style={colors.bg === colors.darkBg ? 'light' : 'dark'} backgroundColor={colors.bg} />
    {!loaded || (!pricesReady && section !== 'Journal') ? <LoadingState /> : <ScrollView ref={content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: wide ? 32 : 16, paddingBottom: contentBottomPadding({ bottomInset: insets.bottom, wide, tabRoute: false, contentGap: wide ? 40 : 22 }), gap: 24, maxWidth: 1440, width: '100%', alignSelf: 'center' }}>
      <AppButton label={am ? 'ተመለስ' : 'Back'} variant="ghost" icon="arrow-back" onPress={() => router.canGoBack() ? router.back() : router.replace('/practice')} /><WorkspaceHeader title={am ? 'የፖርትፎሊዮ ትንታኔ' : 'Portfolio analytics'} subtitle={am ? 'ፖርትፎሊዮና ውጤት' : 'PORTFOLIO & PERFORMANCE'} />
      {am ? <Label muted size={12}>የልምምድ ገበያና ገንዘብ ብቻ</Label> : <PracticeLabel />}
      {!!storageError && <ErrorState message={storageError} retry={retrySave} />}
      {!!priceError && <ErrorState message={priceError} />}
      <SegmentedControl tone="light" labels={am ? sectionsAm : undefined} options={['Open positions', 'Trade history', 'Journal']} value={section}
        onChange={value => { setSection(value); setReviewId(null); setLimit(10); }} />
      {section === 'Journal' ? <TradeJournal focused={focused} history={wallet.history} reviewId={reviewId} onSelect={selectReview} /> : <>
      <GlassCard style={{ padding: 16 }}>
        <Row style={{ flexWrap: 'wrap' }}><Label bold size={20}>{am ? 'ፖርትፎሊዮዎ' : 'Your portfolio'}</Label><Label muted size={12}>{positions.length} {section === 'Open positions' ? (am ? 'ክፍት' : 'open') : (am ? 'ውጤቶች' : 'results')}</Label></Row>
        {section === 'Trade history' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{['All trades', 'Winners', 'Losers', 'Breakeven'].map(value => <Chip key={value} label={am ? filtersAm[value] : value} selected={filter === value} onPress={() => { setFilter(value); setLimit(10); }} />)}</ScrollView>}
        {!positions.length ? <EmptyState icon={section === 'Open positions' ? 'layers-outline' : 'receipt-outline'}
          title={section === 'Open positions' ? (am ? 'ክፍት ግብይት የለም' : 'No open positions')
            : filter === 'All trades' ? (am ? 'የግብይት ማስታወሻዎ እዚህ ይጀምራል' : 'Your journal starts here')
            : (am ? 'የሚዛመድ ግብይት የለም' : 'No matching trades')}
          detail={section === 'Open positions'
            ? (am ? 'የልምምድ ግብይት ይክፈቱና እዚህ ይከታተሉ።' : 'Open a virtual trade from the Trade tab to track your positions here.')
            : (am ? 'ግብይቱን ሲዘጉ ከክፍያ በኋላ ያለው ውጤት እዚህ ይታያል። ሌላ ማጣሪያ ይሞክሩ።' : 'Closed trades appear here with their results after fees. Try another filter or close a practice position.')} />
          : positions.slice(0, limit).map(position => <PositionRow key={position.id} am={am} position={position} quote={quotes[position.symbol]}
            closed={section === 'Trade history'} onReview={() => selectReview(position.id)}
            blocked={!!automaticExitPending} onClose={() => { setCloseError(''); setClosing({ ...position }); }} />)}
        {positions.length > limit && <AppButton variant="secondary" label={am ? `ተጨማሪ ያሳዩ (${positions.length - limit} ቀርቷል)` : `Show more (${positions.length - limit} remaining)`} onPress={() => setLimit(value => value + 10)} />}
        <AppButton variant="secondary" label={am ? 'ወደ ግብይት ይሂዱ' : 'Go to trading'} icon="arrow-forward" onPress={() => router.navigate({ pathname: '/(tabs)/practice', params: { mode: 'sample' } })} />
      </GlassCard>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
        <GlassCard style={{ flex: 1, padding: 24 }}>
          <Row><Label muted size={12}>{am ? 'ጠቅላላ የሂሳብ ዋጋ' : 'Total account equity'}</Label><Icon name="wallet-outline" color={colors.primary} /></Row>
          <Label size={width < 360 ? 32 : 40} bold style={{ fontFamily: fonts.extraBold, letterSpacing: -1.5 }}>{money(stats.equity)}</Label>
          {gain === null ? <Label muted>{am ? 'ዋጋ አልተገኘም። የክፍት ግብይቶች ውጤትና የሂሳብ ዋጋ ስሌት ለጊዜው ቆሟል።' : 'Price unavailable · open P&L and equity paused'}</Label> : <Row style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}><Label bold size={13} color={gain < 0 ? colors.down : colors.up}>{signedMoney(gain)} ({(gain / initialWallet.cash * 100).toFixed(2)}%)</Label><Label muted size={12}>{am ? 'ከመጀመሪያ እስካሁን' : 'all time'}</Label></Row>}
          <Row style={{ flexWrap: 'wrap' }}><Label muted>{am ? 'ከመክፈቻ ክፍያ በኋላ ያለ ቀሪ ሂሳብ' : 'Balance after entry fees'}</Label><Label bold>{money(stats.balance)}</Label></Row>
          <Row style={{ flexWrap: 'wrap', borderTopWidth: 1, borderColor: colors.border, paddingTop: 16 }}><View><Label muted size={12}>{am ? 'ያለዎት ገንዘብ' : 'Available cash'}</Label><Label bold>{money(stats.available)}</Label></View><View><Label muted size={12}>{am ? 'የተያዘ ማርጂን' : 'Used margin'}</Label><Label bold>{money(stats.usedMargin)}</Label></View></Row>
          <Row style={{ flexWrap: 'wrap', gap: 12 }}>
            <View><Label muted size={12}>{am ? 'ነጻ ማርጂን' : 'Free margin'}</Label><Label bold>{money(stats.freeMargin)}</Label></View>
            <View><Label muted size={12}>{am ? 'የማርጂን ደረጃ' : 'Margin level'}</Label><Label bold>{stats.marginLevel === null ? '—' : stats.marginLevel.toFixed(1) + '%'}</Label></View>
          </Row>
          {stats.marginWarning && <View accessibilityRole="alert"><Label bold color={colors.down}>{am ? 'የማርጂን ማስጠንቀቂያ' : 'Margin warning'}</Label></View>}
          {wallet.positions.some(p => (p.leverage ?? 1) > 1) && <Label muted size={12}>{marginRule(am)}</Label>}
        </GlassCard>
        <View style={{ flex: wide ? 1.6 : undefined, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {metrics.map(metric => <GlassCard key={metric.label} style={{ flexBasis: width < 360 ? '100%' : '46%', flexGrow: 1, padding: 18, gap: 8 }}><Label muted size={12}>{metric.label}</Label><Label bold size={24} color={metric.color}>{metric.value}</Label><Label muted size={12}>{metric.detail}</Label></GlassCard>)}
        </View>
      </View>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: 'stretch' }}>
        <GlassCard style={{ flex: wide ? 1.7 : undefined }}>
          <Row><View style={{ flex: 1 }}><Label bold size={20}>{am ? 'የተዘጉ ግብይቶች ቀሪ ሂሳብ' : 'Closed balance curve'}</Label><Label muted size={12}>{am ? 'የተዘጉ ግብይቶች ውጤት ከክፍያ በኋላ' : 'All-time closed results, net of trading fees'}</Label></View><Icon name="pulse-outline" color={colors.primary} /></Row>
          <Label bold size={28}>{money(stats.curve[stats.curve.length - 1])}</Label>
          <EquityCurve values={stats.curve} height={layout.compactHeight ? fitChartHeight(Math.max(80, layout.usableHeight - 180), 140, 100) : 190} />
          <Label muted size={12}>{wallet.history.length ? stats.unrealized === null ? (am ? 'የክፍት ግብይቶች ውጤት አልተገኘም። ገበታው የተዘጉ ግብይቶችን ብቻ ያሳያል።' : 'Open P&L unavailable. This curve only includes closed trades.') : (am ? `ወቅታዊ የሂሳብ ዋጋው የክፍት ግብይቶችን ውጤት ${signedMoney(stats.unrealized)} እና የመክፈቻ ክፍያ ${money(stats.openFees)} ያካትታል። ገበታው ግብይቶች ሲዘጉ ያለውን ቀሪ ሂሳብ ያሳያል።` : `Current equity also includes ${signedMoney(stats.unrealized)} open P&L and ${money(stats.openFees)} in open entry fees. The curve records balances when trades close.`) : (am ? 'ገበታው በ$10,000 ይጀምራል። የመጀመሪያውን ውጤት ለመመዝገብ የልምምድ ግብይት ይዝጉ።' : 'Your curve begins at $10,000. Close a practice trade to record your first result.')}</Label>
        </GlassCard>
        <GlassCard style={{ flex: wide ? 1 : undefined }}>
          <Label bold size={20}>{am ? 'የግብይት ውጤቶች' : 'Trade outcomes'}</Label>
          <Label bold size={36} color={colors.primary}>{stats.winRate === null ? '—' : `${stats.winRate.toFixed(1)}%`}<Label muted size={12}>{am ? ' ትርፋማ ግብይቶች' : ' win rate'}</Label></Label>
          <View accessible accessibilityLabel={(am ? `${stats.wins} ትርፍ፣ ${stats.losses} ኪሳራ፣ ${stats.breakeven} እኩል` : `${stats.wins} winning, ${stats.losses} losing, ${stats.breakeven} breakeven trades`)} style={{ height: 12, borderRadius: 6, overflow: 'hidden', flexDirection: 'row', backgroundColor: colors.raised }}>
            {stats.wins > 0 && <View style={{ flex: stats.wins, backgroundColor: colors.up }} />}
            {stats.losses > 0 && <View style={{ flex: stats.losses, backgroundColor: colors.down }} />}
            {stats.breakeven > 0 && <View style={{ flex: stats.breakeven, backgroundColor: colors.sub }} />}
          </View>
          {[[(am ? 'የትርፍ ግብይቶች' : 'Winning trades'), stats.wins, colors.up], [(am ? 'የኪሳራ ግብይቶች' : 'Losing trades'), stats.losses, colors.down], [(am ? 'ትርፍም ኪሳራም የሌላቸው' : 'Breakeven trades'), stats.breakeven, colors.sub]].map(([label, count, color]) => <Row key={label}><Row style={{ flex: 1, justifyContent: 'flex-start' }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color as string }} /><Label muted size={12} style={{ flex: 1 }}>{label}</Label></Row><Label bold>{count}</Label></Row>)}
          <Label muted size={12}>{am ? 'ከክፍያ በኋላ ትርፍ ያስገኘ ግብይት እንደ ትርፋማ ይቆጠራል። ትርፍም ኪሳራም የሌላቸው ግብይቶች በጠቅላላ ቁጥሩ ውስጥ ይካተታሉ።' : 'A win is a closed trade with positive P&L after fees. Breakeven trades count toward the total.'}</Label>
        </GlassCard>
      </View>
      <GlassCard>
        <Label bold size={20}>{am ? 'የግብይት አፈጻጸም' : 'Performance statistics'}</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
          {[
            [(am ? 'አማካይ ትርፍ' : 'Average win'), optionalMoney(stats.averageWin)], [(am ? 'አማካይ ኪሳራ' : 'Average loss'), optionalMoney(stats.averageLoss)],
            [(am ? 'ከፍተኛ ውጤት' : 'Best trade'), optionalMoney(stats.bestTrade)], [(am ? 'ዝቅተኛ ውጤት' : 'Worst trade'), optionalMoney(stats.worstTrade)],
            [(am ? 'አማካይ ውጤት' : 'Average trade'), optionalMoney(stats.expectancy)], [(am ? 'ከፍተኛው የሂሳብ ቅናሽ' : 'Max. closed drawdown'), wallet.history.length ? `${stats.maxDrawdown.toFixed(2)}%` : '—'],
          ].map(([label, value]) => <View key={label} style={{ flexBasis: wide ? '28%' : '43%', flexGrow: 1, gap: 8 }}><Label muted size={12}>{label}</Label><Label bold size={18}>{value}</Label></View>)}
        </View>
        <Label muted size={12}>{am ? 'ስሌቱ የተዘጉ ግብይቶችን በሙሉ ከክፍያ በኋላ ይጠቀማል። ቅናሹ ከከፍተኛው ቀሪ ሂሳብ ወደ ዝቅተኛው የወረደበትን ትልቁን ልዩነት ያሳያል። ግብይቱ ክፍት እያለ የነበረው ለውጥ አይመዘገብም።' : 'Statistics use all closed trades after fees. Drawdown measures the largest peak-to-trough drop in the closed-trade balance. Changes during open trades are excluded.'}</Label>
      </GlassCard>
      </>}
    </ScrollView>}
    <Sheet visible={!!closing} title={am ? 'የልምምድ ግብይቱ ይዘጋ?' : 'Close virtual position?'} closeLabel={am ? 'ተመለስ' : undefined} onClose={dismissClose}>
      {closing && !preview && <Label>{am ? 'ዋጋው አልተገኘም። ለመዝጋት የልምምድ ዋጋውን ይጠብቁ።' : 'Price unavailable. Wait for a valid simulated quote to close.'}</Label>}
      {closing && preview && closeAsset && exit && <>
        <Label bold>{closing.symbol} · {am ? (closing.direction === 'buy' ? 'ግዢ' : 'ሽያጭ') : closing.direction.toUpperCase()} · {positionSize(closing, am)}</Label>
        <Label>{am ? 'መክፈቻ' : 'Entry'} {closing.entry.toFixed(closeAsset.precision)} · {am ? 'መዝጊያ' : 'Exit'} {exit.toFixed(closeAsset.precision)}</Label>
        <Label muted>{closing.pricingSource === 'moving-demo-v1'
          ? (am ? 'እስኪያረጋግጡ ድረስ ዋጋው ሊለወጥ ይችላል።' : 'The price can move until you confirm.')
          : (am ? 'ይህ የቆየ ግብይት የቀድሞውን ቋሚ ዋጋ ይጠቀማል።' : 'This older position uses its original fixed quote.')}</Label>
        <Label>{am ? 'ከክፍያ በፊት ያለ ትርፍና ኪሳራ' : 'Open P&L before fees'} {signedMoney(preview.gross)}</Label>
        <Label>{am ? 'የተከፈለ የመክፈቻ ክፍያ' : 'Entry fee paid'} {money(closing.fee)} · {am ? 'የመዝጊያ ክፍያ' : 'Closing fee'} {money(preview.exitFee)}</Label>
        <Label bold size={18}>{am ? 'የተጣራ ትርፍና ኪሳራ ግምት' : 'Estimated net P&L'} {signedMoney(preview.net)}</Label>
        {!!closeError && <ErrorState message={closeError} />}
        <AppButton label={am ? 'መዝጋቱን ያረጋግጡ' : 'Confirm close'} variant="danger" busy={saving} disabled={!canConfirm} onPress={confirmClose} />
        <AppButton label={am ? 'ክፍት ይቆይ' : 'Keep position open'} variant="secondary" disabled={saving} onPress={dismissClose} />
      </>}
    </Sheet>
  </SafeAreaView>;
}

function PositionRow({ am, position: p, quote, closed, onClose, onReview, blocked }: { am: boolean; blocked: boolean; position: Position; onReview: () => void; quote: number; closed: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const asset = assets.find(a => a.symbol === p.symbol);
  const mark = p.pricingSource === 'moving-demo-v1' ? quote : undefined;
  const result = closed ? p.pnl ?? null : pnl(p, mark);
  const date = new Date((closed ? p.closed : p.opened) || p.opened);
  return <View style={{ paddingVertical: 16, gap: 10, borderTopWidth: 1, borderColor: colors.border }}>
    <Row style={{ flexWrap: 'wrap' }}><Row style={{ flexShrink: 1 }}><View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}><Icon name={p.direction === 'buy' ? 'arrow-up' : 'arrow-down'} size={18} color={p.direction === 'buy' ? colors.up : colors.down} /></View><View style={{ flexShrink: 1 }}><Label bold>{p.symbol}</Label><Label muted size={12}>{am ? (p.direction === 'buy' ? 'ግዢ' : 'ሽያጭ') : (p.direction === 'buy' ? 'BUY / LONG' : 'SELL / SHORT')} · {positionSize(p, am)} · {p.pricingSource === 'moving-demo-v1' ? (am ? 'የልምምድ ዋጋ' : 'MOVING DEMO') : (am ? 'ቋሚ ዋጋ' : 'LEGACY FIXED')}</Label></View></Row><View><Label bold color={result === null ? colors.sub : result < 0 ? colors.down : result > 0 ? colors.up : colors.sub}>{result === null ? (am ? 'ዋጋ አልተገኘም' : 'Price unavailable') : signedMoney(result)}</Label><Label muted size={12} style={{ textAlign: 'right' }}>{result === null ? '—' : closed ? result > 0 ? (am ? 'የተጣራ ትርፍ' : 'WIN · NET P&L') : result < 0 ? (am ? 'የተጣራ ኪሳራ' : 'LOSS · NET P&L') : (am ? 'እኩል' : 'BREAKEVEN') : (am ? 'ከክፍያ በፊት' : 'UNREALIZED · BEFORE FEES')}</Label></View></Row>
    <Row style={{ flexWrap: 'wrap' }}><Label muted size={12}>{am ? 'መክፈቻ' : 'Entry'} {p.entry.toFixed(asset?.precision ?? 2)}{!closed && asset && result !== null ? ` · ${am ? 'ዋጋ' : 'Mark'} ${(mark ?? asset.price).toFixed(asset.precision)}` : ''}</Label><Label muted size={12}>{am ? (closed ? 'የተዘጋበት' : 'የተከፈተበት') : closed ? 'Closed' : 'Opened'} {date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Label></Row>
    {closed && <Label bold size={13}>{exitLabel(p, am)}</Label>}
    <Label muted size={12}>{am ? 'የኪሳራ ገደብ' : 'Stop'} {p.stopLoss ?? '—'} · {am ? 'ግብ' : 'Target'} {p.takeProfit ?? '—'}{closed && p.exit === undefined ? (am ? ' · የመዝጊያ ዋጋ አልተመዘገበም' : ' · Exit not recorded') : ''}</Label>
    {closed && p.exit !== undefined && <Label muted size={12}>{am ? 'መዝጊያ ' : 'Exit '}{p.exit.toFixed(asset?.precision ?? 2)}{p.exitFee !== undefined ? ` · ${am ? 'ክፍያዎች' : 'Fees'} ${money(p.fee + p.exitFee)}` : ''}</Label>}
    {closed && <AppButton label={am ? 'የግብይቴን ማብራሪያ አሳይ' : 'Explain my trade'} variant="secondary" compact onPress={onReview} />}
    <Label muted size={12}>{am ? 'የመግቢያ ማርጂን' : 'Entry margin'} {money(reservedMargin(p))} · {am ? 'ጠቅላላ የመግቢያ ዋጋ' : 'Entry exposure'} {money(asset ? usdNotional({ ...asset, price: p.entry }, p.quantity) : null)}</Label>
    {!closed && <>
      {!!p.entryPlan?.plannedExit && <Label muted size={12}>{am ? 'የመውጫ ዕቅድ' : 'Planned exit'} · {p.entryPlan.plannedExit}</Label>}
      <Label muted size={12}>{p.automaticExits ? automaticRule(am) : am ? 'ግቦቹ ለማስታወሻ ብቻ ናቸው። «ግብይቱን ዝጋ» ይምረጡ፣ የመዝጊያ ዋጋውንና ክፍያዎቹን ይመርምሩና ያረጋግጡ።' : 'Targets are reminders. Choose Close position, check the exit price and fees, then confirm to finish.'}</Label>
      <AppButton label={am ? 'ግብይቱን ዝጋ' : 'Close position'} disabled={blocked || result === null} variant="secondary" onPress={onClose} /></>}
  </View>;
}
