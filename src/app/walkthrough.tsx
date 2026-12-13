import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { CashExplainer } from '../components/CashExplainer';
import { LessonTip } from '../components/LessonTip';
import { PredictionChart } from '../components/PredictionChart';
import { PracticeAction, PracticeScreen } from '../components/PracticeScreen';
import { AppButton, AppInput, Chip, ErrorState, Label, LoadingState, Row } from '../components/design';
import { useWorkspace } from '../lib/workspace';
import { assets, money, price } from '../lib/market';
import { useLearnerRecord } from '../lib/learnerRecords';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { exitBreakdown, orderCost, validateOrder } from '../lib/simulator';
import { guideSize, newGuide, nextGuide, suggestedMarket, validGuide, type Guided } from '../lib/walkthrough';

export default function Walkthrough() {
  const { loaded, initializationError } = useWorkspace();
  return loaded && !initializationError ? <Guide /> : <LoadingState />;
}
function Guide() {
  const { preferences, lastSymbol, update: save } = useWorkspace();
  const first = assets.find(a => a.symbol === suggestedMarket(preferences, lastSymbol))!;
  const { value: g, ready, error, update, retry } = useLearnerRecord('guide.v1', newGuide(first), validGuide);
  const { market, quotes, paused, ready: prices } = useDemoMarket({ active: true });
  const [message, setMessage] = useState('');
  const leave = () => {
    save({ dismissedGuide: true });
    if (router.canGoBack()) router.back();
    else router.replace('/practice');
  };
  const warning = error ? <View><ErrorState message={error} /><AppButton label="Retry" onPress={retry} /></View> : null;
  if (!ready || !prices) return <PracticeScreen title="Guided trade" back="practice">{warning || <LoadingState />}<AppButton label="Back to Trade" onPress={leave} /></PracticeScreen>;
  const asset = market.getAsset(g.symbol);
  const candles = market.getSeries(g.symbol, '1m').candles.slice(-20);
  const edit = (patch: Partial<Guided>) => {
    setMessage('');
    update(prev => prev.step === 'draft' || prev.step === 'review' ? { ...prev, ...patch, step: 'draft' } : prev);
  };
  const size = guideSize(g.quantity);
  const { collateral, fee } = orderCost(asset, size);
  const act = () => {
    try {
      setMessage('');
      const current = market.getAsset(g.symbol);
      if (g.step === 'draft') validateOrder(g.wallet, current, g.side, size);
      update(prev => nextGuide(prev, g.step, current));
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Check this order and try again.'); }
  };
  const order = g.wallet.positions[0], closed = g.wallet.history[0];
  const mark = quotes[g.symbol];
  const result = order && Number.isFinite(mark) && mark > 0 ? exitBreakdown(order, mark) : null;
  const fx = asset.category === 'Forex';
  const drafting = g.step === 'draft' || g.step === 'review';
  return <PracticeScreen key={g.step} title="Guided trade" back="practice">
    <Row style={{ flexWrap: 'wrap' }}><Label bold size={12}>TUTORIAL · SEPARATE VIRTUAL FUNDS</Label><AppButton variant="ghost" label={closed ? 'Done' : 'Skip for now'} onPress={leave} /></Row>
    {warning}
    <Label bold size={23}>{drafting ? 'Your first order' : closed ? 'What changed?' : 'Your open position'}</Label>
    <Label>Available {money(g.wallet.cash)} · Your main portfolio is unchanged.</Label>
    {g.step === 'draft' && <>
      <Label muted>Start with your preferred market or choose another. Read the latest one-minute candle. The body runs from open to close. The thin line shows the range.</Label>
      <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>{assets.map(a => <Chip key={a.symbol} selected={a.symbol === g.symbol} label={a.symbol} onPress={() => { edit(newGuide(a)); save({ lastSymbol: a.symbol }); }} />)}</Row>
    </>}
    {!closed && <>
      <Label bold>{asset.symbol} · {price(asset)} · Simulated {paused ? '· Paused' : '· 1m'}</Label>
      <PredictionChart current candles={candles} precision={asset.precision} indicators={false} split={0} revealed={false} height={180} />
    </>}
    {g.step === 'draft' && <>
      <Label>Which direction do you want to test? A buy gains if price rises. A sell gains if it falls. Costs apply either way.</Label>
      <Row style={{ justifyContent: 'flex-start' }}>{(['buy', 'sell'] as const).map(side => <Chip key={side} label={side.toUpperCase()} selected={side === g.side} onPress={() => edit({ side })} />)}</Row>
      <AppInput label="Quantity in units" value={g.quantity} maxLength={32} keyboardType="decimal-pad" onChangeText={quantity => edit({ quantity })} />
      <Label muted>Twice the quantity doubles your exposure. Choose a price where you intend to leave if the move goes against you. All exits here are manual.</Label>
    </>}
    {drafting && <>
      {g.step === 'review' && <Label bold size={18}>Review {g.side.toUpperCase()} · {size} units of {g.symbol}</Label>}
      <Label>Reserve {money(collateral)} at 1:1. Opening costs {money(fee)}. Closing costs another 0.02% of exit value. The simulated quote can move until you confirm.</Label>
      <Label muted>You decide when to close. No target triggers an automatic exit.</Label>
      {!!message && <ErrorState message={message} />}
      <PracticeAction label={g.step === 'draft' ? 'Review tutorial order' : 'Confirm virtual ' + g.side} onPress={act} />
      {g.step === 'review' && <AppButton label="Edit order" variant="secondary" onPress={() => edit({})} />}
      {g.step === 'draft' && <View style={{ gap: 6 }}>
        <Label bold>Need a hint?</Label>
        {[3, ...(fx ? [5, 9] : []), 16, 10, 38, 36, 39].map(number => <LessonTip number={number} key={number} />)}
      </View>}
    </>}
    {!!order && <>
      <Label bold>{order.direction.toUpperCase()} · {order.quantity} units · Entry {order.entry.toFixed(asset.precision)}</Label>
      <CashExplainer position={order} tutorial={g.wallet} />
      {result ? <Label>Move {money(result.gross)} · Entry fee {money(order.fee)} · Estimated close fee {money(result.exitFee)} · Net if closed now {money(result.net)}</Label> : <Label>Price unavailable</Label>}
      <Label muted>Compare the current quote with your intended exit. The quote can move during review. Only your confirmation closes the order.</Label>
      {!!message && <ErrorState message={message} />}
      <PracticeAction disabled={!result} label={g.step === 'filled' ? 'View open position' : g.step === 'watch' ? 'Review manual close' : 'Confirm close'} onPress={act} />
      {g.step === 'closing' && <AppButton label="Keep open" variant="secondary" onPress={() => update(prev => prev.step === 'closing' ? { ...prev, step: 'watch' } : prev)} />}
    </>}
    {!!closed && <>
      <Label bold size={24}>Net result {money(closed.pnl!)}</Label>
      <Label>{closed.direction.toUpperCase()} · {closed.quantity} {closed.symbol} · {closed.entry.toFixed(asset.precision)} → {closed.exit!.toFixed(asset.precision)}</Label>
      <Label>Price move {money(exitBreakdown(closed, closed.exit!).gross)}. Both fees cost {money(closed.fee + closed.exitFee!)}. The reserved amount is available again.</Label>
      <PracticeAction label="Return to Trade" onPress={leave} />
      <AppButton variant="secondary" label="Practice again" onPress={() => update(() => newGuide(first))} />
      <LessonTip number={73} />
    </>}
  </PracticeScreen>;
}
