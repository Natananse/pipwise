import React, { useLayoutEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { CashExplainer } from '../components/CashExplainer';
import { LessonTip } from '../components/LessonTip';
import { PredictionChart } from '../components/PredictionChart';
import { LockedLeverage, LotControls } from '../components/LotControls';
import { lotSize } from '../lib/contracts';
import { positionSize, readLots } from '../lib/tradeLabels';
import { PracticeAction, PracticeScreen } from '../components/PracticeScreen';
import { AppButton, GlassCard, Chip, ErrorState, Label, LoadingState, Row } from '../components/design';
import { useWorkspace } from '../lib/workspace';
import { assets, money, price } from '../lib/market';
import { useLearnerRecord } from '../lib/learnerRecords';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { exitBreakdown } from '../lib/simulator';
import { tradeExplanation } from '../lib/tradeJournal';
import { guidePreview, guideSize, newGuide, nextGuide, suggestedMarket, validGuide, type Guided } from '../lib/walkthrough';

const steps = {
  draft: ['Choose a market and size', 'ገበያና መጠን ይምረጡ'],
  review: ['Check the costs', 'ክፍያዎቹን ይመርምሩ'],
  filled: ['Your order is open', 'ግብይትዎ ተከፍቷል'],
  watch: ['Follow the price move', 'የዋጋውን ለውጥ ይከታተሉ'],
  closing: ['Review the exit', 'መዝጊያውን ይመርምሩ'],
  result: ['Explain the result', 'ውጤቱን ይገምግሙ'],
};
const wrap = { flexWrap: 'wrap', justifyContent: 'flex-start' } as const;
export default function Walkthrough() {
  const { loaded, initializationError } = useWorkspace();
  return loaded && !initializationError ? <Guide /> : <LoadingState />;
}

function Guide() {
  const { preferences, lastSymbol, language, update: save } = useWorkspace();
  const am = language === 'am';
  const title = am ? 'የግብይት መመሪያ' : 'Guided trade';
  const first = assets.find(a => a.symbol === suggestedMarket(preferences, lastSymbol))!;
  const { value: g, ready, error, update, retry } = useLearnerRecord('guide.v1', newGuide(first), validGuide);
  const running = ready && g.step !== 'result';
  const { market, quotes, paused, ready: prices } = useDemoMarket({ active: running, observe: running });
  const [message, setMessage] = useState('');
  const [hints, setHints] = useState(false);
  const [showImpact, setShowImpact] = useState(false);
  const focused = useIsFocused();
  const visible = useRef<Guided | null>(null);
  useLayoutEffect(() => {
    if (!focused || !ready) return;
    visible.current = g;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') { visible.current = g; return; }
      visible.current = null;
      // Preserve the tutorial and its wallet but require a fresh manual review.
      update(prev => prev.step === 'review' || prev.step === 'closing'
        ? { ...prev, step: prev.step === 'review' ? 'draft' : 'watch' } : prev);
    });
    return () => { subscription.remove(); visible.current = null; };
  }, [focused, g, ready, update]);
  const leave = () => {
    visible.current = null;
    save({ dismissedGuide: true });
    if (router.canGoBack()) router.back();
    else router.replace('/practice');
  };
  const warning = error ? <View><ErrorState message={am ? 'የመመሪያውን ሂደት መጫን ወይም ማስቀመጥ አልተቻለም።' : error} /><AppButton label={am ? 'እንደገና ይሞክሩ' : 'Retry'} onPress={retry} /></View> : null;
  if (!ready || !prices) return <PracticeScreen title={title} back="practice">{warning || <LoadingState />}<AppButton label={am ? 'ወደ ግብይት ተመለስ' : 'Back to Trade'} onPress={leave} /></PracticeScreen>;
  const asset = market.getAsset(g.symbol);
  const edit = (patch: Partial<Guided>) => {
    setMessage('');
    update(prev => prev.symbol === g.symbol && prev.step === g.step && (prev.step === 'draft' || prev.step === 'review')
      ? { ...prev, ...patch, step: 'draft' } : prev);
  };
  const original = lotSize(g.symbol, guideSize(g.quantity));
  const draft = g.lotDraft ?? (Number.isFinite(original) ? String(original) : '');
  const preview = guidePreview(g, asset);
  const act = () => {
    if (visible.current !== g || error || AppState.currentState !== 'active') return;
    try {
      setMessage('');
      const current = market.getAsset(g.symbol);
      if ((g.step === 'draft' || g.step === 'review') && !guidePreview(g, current)) {
        setMessage(am ? 'መጠኑንና ያለዎትን ሂሳብ ያረጋግጡ።' : 'Check the lot size and available balance.');
        return;
      }
      update(prev => prev === g ? nextGuide(prev, g.step, current) : prev);
    } catch {
      setMessage(am ? 'የልምምድ ዋጋውን አረጋግጠው እንደገና ይሞክሩ።' : 'Check the simulated price and try again.');
    }
  };
  const order = g.wallet.positions[0], closed = g.wallet.history[0];
  const mark = quotes[g.symbol];
  const result = order && Number.isFinite(mark) && mark > 0 ? exitBreakdown(order, mark) : null;
  const outcome = closed && tradeExplanation(closed, am);
  const drafting = g.step === 'draft' || g.step === 'review';
  const step = Object.keys(steps).indexOf(g.step) + 1;
  const side = am ? (g.side === 'buy' ? 'ግዢ' : 'ሽያጭ') : g.side.toUpperCase();
  return <PracticeScreen key={g.step} title={title} back="practice">
    <Row style={{ flexWrap: 'wrap' }}>
      <Label bold size={13}>{am ? 'ደረጃ' : 'Step'} {step} / 6</Label>
      <AppButton compact variant="ghost" label={closed ? (am ? 'ጨርስ' : 'Done') : (am ? 'ለአሁን ዝለል' : 'Skip for now')} onPress={leave} />
    </Row>
    <Row style={{ gap: 4 }}>{Object.keys(steps).map((key, i) => <View key={key} style={{ flex: 1, height: 5, borderRadius: 4, backgroundColor: i < step ? '#18754D' : '#DDE2D7' }} />)}</Row>
    {warning}
    <Label bold size={23}>{steps[g.step][am ? 1 : 0]}</Label>
    <Label>{am ? `የመማሪያ ሂሳብ · ያለዎት ${money(g.wallet.cash)}። ዋናው የልምምድ ሂሳብዎ አይቀየርም።` : `Tutorial funds · ${money(g.wallet.cash)} available. Your main practice wallet stays separate.`}</Label>
    {g.step === 'draft' && <>
      <Label muted>{am ? 'ገበያ ይምረጡ። የአንድ ደቂቃ ሻማ አካል መክፈቻና መዝጊያውን፣ ቀጭኑ መስመር የዋጋውን ወሰን ያሳያል።' : 'Each candle covers one minute. Its body shows the open and close. The thin line shows the range.'}</Label>
      <Row style={wrap}>{assets.map(a => <Chip key={a.symbol} selected={a.symbol === g.symbol} label={a.symbol} onPress={() => {
        if (a.symbol !== g.symbol && visible.current === g) { edit(newGuide(a)); save({ lastSymbol: a.symbol }); }
      }} />)}</Row>
    </>}
    {!closed && <>
      <Label bold>{asset.symbol} · {price(asset)} · {am ? 'የልምምድ ዋጋ' : 'Simulated'} {paused ? (am ? '· ቆሟል' : '· Paused') : '· 1m'}</Label>
      {g.step !== 'review' && g.step !== 'closing' && <PredictionChart current candles={market.getSeries(g.symbol, '1m').candles.slice(-20)} precision={asset.precision} indicators={false} split={0} revealed={false} height={180} />}
    </>}
    {g.step === 'draft' && <>
      <Label>{am ? 'ከክፍያ በፊት ዋጋ ሲጨምር ግዢ፣ ሲቀንስ ሽያጭ ትርፍ ያስገኛል። የትኛውን መሞከር ይፈልጋሉ?' : 'Before fees, a buy gains if price rises. A sell gains if it falls. Which direction do you want to test?'}</Label>
      <Row style={wrap}>{(['buy', 'sell'] as const).map(value => <Chip key={value} label={am ? (value === 'buy' ? 'ግዢ' : 'ሽያጭ') : value.toUpperCase()} selected={value === g.side} onPress={() => edit({ side: value })} />)}</Row>
      <LotControls symbol={g.symbol} am={am} value={draft} onChange={lotDraft => {
        const { quantity } = readLots(g.symbol, lotDraft);
        edit({ lotDraft, quantity: Number.isFinite(quantity) ? String(quantity) : '' });
      }} />
      <LockedLeverage symbol={g.symbol} am={am} />
      <Label muted>{am ? 'መጠኑን በእጥፍ ሲጨምሩ የዋጋው ለውጥ ተፅዕኖና ክፍያዎቹም በእጥፍ ይጨምራሉ።' : 'At the same prices, doubling the lot size doubles the effect of a price move and both fees.'}</Label>
    </>}
    {drafting && <>
      {preview ? <GlassCard style={{ gap: 8, padding: 16 }}>
        <Label bold size={18}>{side} · {g.symbol} · {positionSize({ symbol: g.symbol, quantity: preview.quantity }, am)}</Label>
        <Label>{am ? 'የሚያዝ ገንዘብ' : 'Reserved at 1:1'} {money(preview.collateral)} · {am ? 'የመክፈቻ ክፍያ' : 'Entry fee'} {money(preview.fee)}</Label>
        <Label>{am ? 'ከመክፈቻ በኋላ የሚቀር ገንዘብ' : 'Available after entry'} {money(preview.available)}</Label>
        {g.step === 'review' && <>
          <Label bold>{am ? 'ዋጋው ባይቀየርስ?' : 'What if the price stays flat?'}</Label>
          <Label>{am ? `በተመሳሳይ ዋጋ ሲዘጉ የመዝጊያ ክፍያው ${money(preview.flat.exitFee)} ነው። የተጣራ ውጤቱ ${money(preview.flat.net)} ይሆናል።` : `At the entry price, the closing fee would be ${money(preview.flat.exitFee)}, leaving ${money(preview.flat.net)} after both fees.`}</Label>
          <AppButton compact variant="secondary" label={showImpact ? (am ? 'ምሳሌውን ደብቅ' : 'Hide example') : (am ? 'ዋጋው በ1% ተቃራኒ አቅጣጫ ቢሄድስ?' : 'What if it moves 1% against me?')} onPress={() => setShowImpact(!showImpact)} />
          {showImpact && <Label>{am ? `ምሳሌ ብቻ። በ${preview.adversePrice} ቢዘጉ ከክፍያ በኋላ ውጤቱ ${money(preview.adverse.net)} ይሆናል።` : `Example only. Closing at ${preview.adversePrice} would leave ${money(preview.adverse.net)} net. A larger move can cause a larger loss.`}</Label>}
        </>}
      </GlassCard> : <ErrorState message={am ? 'ከዜሮ በላይ የሆነና ከክፍያ ጋር በሂሳብዎ የሚሸፈን መጠን ያስገቡ።' : 'Choose a valid lot size that fits your tutorial funds including the fee.'} />}
      {g.step === 'review' && <Label muted>{am ? 'ሲከፍቱና ሲዘጉ 0.02% ይከፍላሉ። እስኪያረጋግጡ ዋጋው ሊቀየር ይችላል። ግብይቱን እርስዎ ይዘጋሉ።' : 'Opening and closing each cost 0.02%. Prices can move until you confirm. Decide how you would exit. Every close here is manual.'}</Label>}
      {!!message && <ErrorState message={message} />}
      <PracticeAction disabled={!preview || !!error} label={g.step === 'draft' ? (am ? 'ትዕዛዙን ይመርምሩ' : 'Review tutorial order') : (am ? `የልምምድ ${side} ያረጋግጡ` : 'Confirm virtual ' + g.side)} onPress={act} />
      {g.step === 'review' ? <AppButton label={am ? 'ትዕዛዙን አስተካክል' : 'Edit order'} variant="secondary" onPress={() => edit({})} /> : <>
        <AppButton compact variant="ghost" label={hints ? (am ? 'ፍንጮቹን ደብቅ' : 'Hide hints') : (am ? 'ፍንጭ ይፈልጋሉ?' : 'Need a hint?')} onPress={() => setHints(!hints)} />
        {hints && [3, ...(asset.category === 'Forex' ? [5, 9] : []), 16, 10, 38, 36, 39].map(number => <LessonTip number={number} key={number} />)}
      </>}
    </>}
    {!!order && <>
      <Label bold>{side} · {positionSize(order, am)} · {am ? 'መክፈቻ' : 'Entry'} {order.entry.toFixed(asset.precision)}</Label>
      {g.step === 'filled' && <Label>{am ? 'የተያዘው ገንዘብ ሲዘጉ ይመለሳል። የመክፈቻ ክፍያው ተከፍሏል።' : 'Reserved cash comes back when you close. The entry fee has already been paid.'}</Label>}
      <CashExplainer position={order} tutorial={g.wallet} />
      {result ? <>
        <Label>{am ? 'የዋጋ ለውጥ' : 'Price effect'} {money(result.gross)} · {am ? 'የመክፈቻ ክፍያ' : 'Entry fee'} {money(order.fee)} · {am ? 'የሚገመት የመዝጊያ ክፍያ' : 'Estimated close fee'} {money(result.exitFee)}</Label>
        <Label bold size={18}>{am ? 'አሁን ቢዘጉ የተጣራ ውጤት' : 'Net if closed now'} {money(result.net)}</Label>
      </> : <Label>{am ? 'ዋጋው አልተገኘም' : 'Price unavailable'}</Label>}
      <Label muted>{am ? 'የአሁኑን ዋጋ ካቀዱት መውጫ ጋር ያነጻጽሩ። ዋጋው ሊቀየር ይችላል። ሲያረጋግጡ ብቻ ይዘጋል።' : 'Compare the quote with your intended exit. The price can move during review. Only your confirmation closes the order.'}</Label>
      {!!message && <ErrorState message={message} />}
      <PracticeAction disabled={!result || !!error} label={g.step === 'filled' ? (am ? 'ክፍቱን ግብይት ይመልከቱ' : 'View open position') : g.step === 'watch' ? (am ? 'መዝጊያውን ይመርምሩ' : 'Review manual close') : (am ? 'መዝጋቱን ያረጋግጡ' : 'Confirm close')} onPress={act} />
      {g.step === 'closing' && <AppButton label={am ? 'ክፍት ይቆይ' : 'Keep open'} variant="secondary" onPress={() => update(prev => prev === g ? { ...prev, step: 'watch' } : prev)} />}
    </>}
    {!!closed && outcome && <>
      <Label bold size={24}>{am ? 'የተጣራ ውጤት' : 'Net result'} {money(outcome.net)}</Label>
      <Label>{side} · {closed.symbol} · {positionSize(closed, am)} · {closed.entry.toFixed(asset.precision)} → {closed.exit!.toFixed(asset.precision)}</Label>
      <Label>{outcome.movement} {outcome.impact}</Label>
      <Label muted>{am ? 'የተያዘው ገንዘብ ተመልሷል። በዋናው የልምምድ ሂሳብዎ የተዘጉ ግብይቶችን በማስታወሻዎ ይገምግሙ።' : 'Your reserved cash is available again. On the main practice wallet, you can review each closed trade in Portfolio → Journal.'}</Label>
      <PracticeAction label={am ? 'ወደ ግብይት ተመለስ' : 'Return to Trade'} onPress={leave} />
      <AppButton variant="secondary" label={am ? 'እንደገና ይለማመዱ' : 'Practice again'} onPress={() => { setShowImpact(false); setHints(false); update(prev => prev === g ? newGuide(first) : prev); }} />
      <LessonTip number={73} />
    </>}
  </PracticeScreen>;
}
