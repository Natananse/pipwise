import React, { useLayoutEffect, useRef, useState } from "react";
import { AppState, Pressable } from "react-native";
import { Asset, money, price } from "../lib/market";
import { Direction, orderCost, type OrderSettings, Position, summary, validateOrder, type Wallet } from "../lib/simulator";
import { lightHaptic } from '../lib/haptics';
import { practiceNumber } from '../lib/practiceNumber';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { useWorkspace } from "../lib/workspace";
import { useTheme } from "../lib/theme";
import { estimateOrderRisk } from '../lib/orderRisk';
import { contractFor } from '../lib/contracts';
import { orderError, automaticRule, exitLabel, marginRule, positionSize, readLots } from '../lib/tradeLabels';
import { LotControls, Leverage } from './LotControls';
import { RiskRing } from './RiskRing';
import { CashExplainer } from './CashExplainer';
import {
  AppButton,
  AppInput,
  Badge,
  ErrorState,
  GlassCard,
  Icon,
  Label,
  Row,
  Sheet,
} from "./design";

function draft(direction: Direction | null, symbol: string, error = '') {
  return { direction, symbol, reviewedWallet: null as Wallet | null, error };
}

export function OrderBottomSheet({
  asset,
  direction,
  onClose,
  onPortfolio,
  onSaving,
  active = true,
}: {
  asset: Asset;
  direction: Direction | null;
  onClose: () => void;
  onPortfolio?: () => void;
  onSaving?: (busy: boolean) => void;
  active?: boolean;
}) {
  const { wallet, trade, language, preferences, automaticExitPending, storageError, retrySave } = useWorkspace();
  const { snapshot, ready, quotes } = useDemoMarket();
  const { colors } = useTheme();
  const am = language === 'am';
  const side = direction === 'buy' ? (am ? 'ይግዙ' : 'Buy') : (am ? 'ይሽጡ' : 'Sell');
  const [advanced, setAdvanced] = useState(() => preferences?.experience !== 'Complete beginner');
  const minimum = contractFor(asset.symbol).minLots.toFixed(2);
  const [lotDraft, setLotDraft] = useState(minimum);
  const [leverage, setLeverage] = useState(1);
  const [automaticExits, setAutomaticExits] = useState(false);
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [planning, setPlanning] = useState(false);
  const [reason, setReason] = useState('');
  const [plannedExit, setPlannedExit] = useState('');
  const [loss, setLoss] = useState('');
  const [filled, setFilled] = useState<Position | null>(null);
  const [step, setStep] = useState(() => draft(direction, asset.symbol));
  const approval = useRef<typeof step | null>(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const sameOrder = step.direction === direction && step.symbol === asset.symbol;
  const review = sameOrder && step.reviewedWallet !== null && (busy || (active && ready && !automaticExitPending && step.reviewedWallet === wallet));
  const error = sameOrder ? step.error : '';
  if (!sameOrder || (step.reviewedWallet && !review)) setStep(draft(direction, asset.symbol));
  const resetReview = () => {
    approval.current = null;
    setStep(draft(direction, asset.symbol));
  };

  const { lots, quantity: q } = readLots(asset.symbol, lotDraft);
  const settings: OrderSettings = { lots, leverage, automaticExits };
  const stop = sl.trim() ? practiceNumber(sl) : undefined;
  const target = tp.trim() ? practiceNumber(tp) : undefined;
  const lossLimit = loss.trim() ? practiceNumber(loss) : undefined;
  const plan = planning && (reason.trim() || plannedExit.trim() || loss.trim())
    ? { reason: reason.trim(), plannedExit: plannedExit.trim(), lossLimit } : undefined;
  let issue = '';
  if (direction && !filled && !busy) {
    try {
      if (!ready) throw new Error('A valid simulated quote is required.');
      if (!Number.isFinite(q)) throw new Error('Check the lot minimum and step.');
      validateOrder(wallet, asset, direction, q, stop, target, { ...settings, quotes });
      if (plan && lossLimit !== undefined && (!Number.isFinite(lossLimit) || lossLimit <= 0))
        throw new Error('Enter a planned loss limit greater than zero or leave it blank.');
    } catch (e) { issue = orderError(e, am); }
  }
  // Only the visible, committed review may confirm. A delayed press from a
  // previous sheet or tab must never place an order, even after switching back.
  useLayoutEffect(() => {
    if (!review || busy || issue) return;
    approval.current = step;
    const visibility = AppState.addEventListener('change', state => {
      if (state !== 'active' && approval.current === step) {
        approval.current = null;
        setStep(draft(step.direction, step.symbol));
      }
    });
    return () => {
      visibility.remove();
      approval.current = null;
    };
  }, [busy, issue, review, step]);
  if (!direction) return null;
  const { margin, exposure, fee, required } = orderCost(asset, q, leverage);
  const account = summary(wallet, quotes);
  const close = () => {
    if (busy || (submitting.current && !filled)) return;
    submitting.current = false;
    setFilled(null);
    resetReview();
    setLotDraft(minimum);
    setLeverage(1);
    setAutomaticExits(false);
    setSl("");
    setTp("");
    setPlanning(false); setReason(''); setPlannedExit(''); setLoss('');
    onClose();
  };
  const submit = async () => {
    if (automaticExitPending || issue || !active || !ready || !direction || submitting.current || (review && approval.current !== step)) return;
    if (AppState.currentState === 'inactive' || AppState.currentState === 'background') return;
    let position: Position;
    try {
      if (!review) {
        setStep({ ...draft(direction, asset.symbol), reviewedWallet: wallet });
        return;
      }
      // Lock synchronously, including two presses before React can render busy.
      approval.current = null;
      submitting.current = true;
      setBusy(true);
      onSaving?.(true);
      position = await trade(asset, direction, q, stop, target, plan, settings);
    } catch (e) {
      submitting.current = false;
      setStep(draft(direction, asset.symbol, orderError(e, am)));
      if (stop !== undefined || target !== undefined || plan) setAdvanced(true);
      return;
    } finally {
      if (review) {
        setBusy(false);
        onSaving?.(false);
      }
    }
    setFilled(position);
    lightHaptic();
  };
  const none = am ? 'የለም' : 'None';
  const targets = `${am ? 'የኪሳራ ገደብ' : 'Stop loss'} ${sl.trim() || none} · ${am ? 'የትርፍ ግብ' : 'Take profit'} ${tp.trim() || none}`;
  const quote = `${price(asset)} ${asset.symbol.split('/')[1]}`;
  const isOpen = filled && wallet.positions.some(position => position.id === filled.id);
  const closed = filled && wallet.history.find(position => position.id === filled.id);
  const automaticLabel = am ? 'ራስ-ሰር የልምምድ መዝጊያ' : 'Automatic simulated exits';
  const manual = am ? 'ግቦቹ ለማስታወሻ ናቸው። በፖርትፎሊዮ ውስጥ እርስዎ ይዝጉት።' : 'Targets are reminders. Close manually in Portfolio.';
  const metric = (label: string, number: number | null) => (
    <Row style={{ flexWrap: 'wrap', gap: 8 }}>
      <Label muted>{label}</Label>
      <Label bold>{money(number)}</Label>
    </Row>
  );
  return (
    <Sheet visible closeLabel={am ? 'ዝጋ' : undefined}
      scrollKey={filled ? 'filled' : review ? 'review' : 'draft'}
      onClose={close}
      title={filled ? (am ? 'ትዕዛዙ ተፈጽሟል' : 'Order placed') : `${side} ${asset.symbol}`}
    >
      {filled ? (
        <>
          <Icon name="checkmark-circle" size={54} color={colors.sheetUp} />
          <Label size={20} bold>{am ? 'የልምምድ ትዕዛዝዎ ተቀምጧል' : 'Practice order saved'}</Label>
          <Label>{am ? (filled.direction === 'buy' ? 'ግዢ' : 'ሽያጭ') : filled.direction.toUpperCase()} · {filled.symbol} · {positionSize(filled, am)}</Label>
          <Label bold>{am ? 'የተፈጸመበት የልምምድ ዋጋ' : 'Filled at'} {filled.entry.toFixed(asset.precision)} {filled.symbol.split('/')[1]}{!am && ' · simulated'}</Label>
          <Label muted>{am ? 'የመክፈቻ ክፍያ' : 'Entry fee'} {money(filled.fee)} · {am ? 'ያለዎት ገንዘብ' : 'Virtual cash'} {money(account.available)}</Label>
          {isOpen && <Label muted>{filled.automaticExits ? automaticRule(am) : manual}</Label>}
          {closed && <Label bold>{exitLabel(closed, am)} · {money(closed.pnl ?? null)}</Label>}
          {isOpen && onPortfolio && <AppButton label={am ? 'ክፍቱን ግብይት ይመልከቱ' : 'View open position'} onPress={() => { close(); onPortfolio(); }} />}
          {isOpen && <CashExplainer position={filled} />}
          <AppButton label={am ? 'ወደ ልምምድ ይመለሱ' : 'Back to workspace'} variant="secondary" onPress={close} />
        </>
      ) : (
        <>
          <Badge>{am ? 'ይህ ግብይት በልምምድ ገንዘብ ብቻ ይፈጸማል' : 'VIRTUAL ORDER · NO REAL MONEY'}</Badge>
          {!review && <Row style={{ flexWrap: 'wrap' }}>
            <Label muted>{am ? 'ወቅታዊ የልምምድ ዋጋ' : 'Current simulated price'}</Label>
            <Label size={18} bold>{quote}</Label>
          </Row>}
          <Label muted size={11}>{new Date(snapshot.asOf).toISOString().slice(11, 19)} UTC</Label>
          {review ? (
            <GlassCard style={{ padding: 16, gap: 8 }}>
              <Label bold>{am ? 'ትዕዛዝዎን ይመርምሩ' : 'Review your order'}</Label>
              <Label>{side.toUpperCase()} · {asset.symbol} · {positionSize({ ...settings, symbol: asset.symbol, quantity: q }, am)}</Label>
              <Label bold>{am ? 'ወቅታዊ ዋጋ' : 'Current quote'} {quote}</Label>
              <Label muted>{targets}</Label>
              <Label bold>{automaticExits ? automaticLabel : manual}</Label>
              {automaticExits && <Label muted size={12}>{automaticRule(am)}</Label>}
              {plan && <>
                <Label bold>{am ? 'የመግቢያ ዕቅድ' : 'Plan at entry'}</Label>
                {!!plan.reason && <Label>{plan.reason}</Label>}
                {!!plan.plannedExit && <Label>{am ? 'የመውጫ ዕቅድ' : 'Planned exit'} · {plan.plannedExit}</Label>}
                {plan.lossLimit !== undefined && <Label>{am ? 'የኪሳራ ገደብ' : 'Loss limit'} · {money(plan.lossLimit)} {am ? '(በእጅ)' : '(manual)'}</Label>}
              </>}
              <Label muted size={12}>{am
                ? 'ዋጋው ሊለወጥ ይችላል። ትዕዛዙ ሲያረጋግጡት ባለው የልምምድ ዋጋ ይፈጸማል።'
                : 'Prices can move during review. Your order fills at the current simulated quote when confirmed.'}</Label>
            </GlassCard>
          ) : (
            <>
              <LotControls symbol={asset.symbol} am={am} value={lotDraft} onChange={value => { setLotDraft(value); resetReview(); }} />
              <Leverage symbol={asset.symbol} am={am} value={leverage} onChange={value => { setLeverage(value); resetReview(); }} />
              <AppButton variant="secondary" icon={advanced ? 'chevron-up' : 'chevron-down'}
                label={am ? (advanced ? 'ግቦችንና ዕቅድን ደብቅ' : 'ግቦችና ዕቅድ (አማራጭ)') : (advanced ? 'Hide targets and plan' : 'Targets and plan (optional)')}
                onPress={() => setAdvanced(value => !value)} />
              {!advanced && (automaticExits || stop !== undefined || target !== undefined || plan) && <Label muted>{targets}{automaticExits && ' · ' + automaticLabel}{plan && (am ? ' · ዕቅድ ታክሏል' : ' · Plan added')}</Label>}
              {advanced && <>
                <Pressable accessibilityRole="switch" accessibilityLabel={automaticLabel} accessibilityState={{ checked: automaticExits }}
                  style={{ paddingVertical: 12 }} onPress={() => { setAutomaticExits(!automaticExits); resetReview(); }}>
                  <Row style={{ flexWrap: 'wrap', gap: 8 }}>
                    <Label bold>{automaticLabel}</Label>
                    <Badge>{automaticExits ? (am ? 'በርቷል' : 'On') : (am ? 'ጠፍቷል' : 'Off')}</Badge>
                  </Row>
                </Pressable>
                <Label muted size={13}>{automaticExits ? automaticRule(am) : manual}</Label>
                <AppInput
                  label={am ? 'የኪሳራ ገደብ (አማራጭ)' : 'Stop loss (optional)'}
                  keyboardType="decimal-pad"
                  value={sl}
                  onChangeText={value => { setSl(value); resetReview(); }}
                  placeholder={am ? 'ዋጋ' : 'Price level'}
                />
                <AppInput
                  label={am ? 'የትርፍ ግብ (አማራጭ)' : 'Take profit (optional)'}
                  keyboardType="decimal-pad"
                  value={tp}
                  onChangeText={value => { setTp(value); resetReview(); }}
                  placeholder={am ? 'ዋጋ' : 'Price level'}
                />
                <AppButton compact variant="secondary" label={am ? (planning ? 'ዕቅዱን አስወግድ' : 'ዕቅድ ያክሉ (አማራጭ)') : planning ? 'Omit plan' : 'Add a plan (optional)'} onPress={() => { setPlanning(!planning); resetReview(); }} />
                {planning && <>
                  <Label muted size={12}>{am ? 'ግብይቱ ሲከፈት መጠኑና ዕቅድዎ በዚህ መሣሪያ ይቀመጣሉ። የጻፉት ዕቅድ ብቻውን ግብይት አይዘጋም።' : 'Your size and plan are saved on this device at entry. Written plans and loss limits never trigger an exit.'}</Label>
                  <AppInput label={am ? 'ይህን ግብይት ለምን መረጡ?' : 'Why this trade?'} value={reason} maxLength={280} multiline onChangeText={value => { setReason(value); resetReview(); }} />
                  <AppInput label={am ? 'የመውጫ ዕቅድ' : 'Planned exit'} value={plannedExit} placeholder={am ? 'ዋጋ ወይም ሁኔታ' : 'Price level or condition'} maxLength={280} multiline onChangeText={value => { setPlannedExit(value); resetReview(); }} />
                  <AppInput label={am ? 'ያቀዱት የኪሳራ ገደብ (USD)' : 'Planned loss limit (USD)'} keyboardType="decimal-pad" value={loss} onChangeText={value => { setLoss(value); resetReview(); }} />
                </>}
              </>}
            </>
          )}
          <GlassCard style={{ padding: 16, gap: 8 }}>
            {Number.isFinite(q) && !review && <Label bold>{positionSize({ ...settings, symbol: asset.symbol, quantity: q }, am)}</Label>}
            {metric(am ? 'ጠቅላላ የግብይት ዋጋ' : 'Exposure', exposure)}
            {metric(am ? 'የሚያስፈልግ ማርጂን' : 'Required margin', margin)}
            {metric(am ? 'የመክፈቻ ክፍያ · 0.02%' : 'Entry fee · 0.02%', fee)}
            {metric(am ? 'የመዝጊያ ክፍያ ግምት' : 'Estimated exit fee', fee)}
            {metric(am ? 'ያለዎት ገንዘብ' : 'Virtual cash', account.cash)}
            {metric(am ? 'የሂሳብ ዋጋ' : 'Virtual equity', account.equity)}
            {metric(am ? 'የተያዘ ማርጂን' : 'Used margin', account.usedMargin)}
            {metric(am ? 'ነጻ ማርጂን' : 'Free margin', account.freeMargin)}
            {metric(am ? 'ከግብይቱ በኋላ ነጻ ማርጂን' : 'Free margin after entry', account.freeMargin === null ? null : account.freeMargin - required)}
            <Label muted size={12}>{am ? 'ነጻ ማርጂን ከሂሳብ ዋጋ የተያዘው ማርጂን ሲቀነስ ነው። የመዝጊያ ክፍያ ግምት በአሁኑ ዋጋ ነው። ሲዘጋ ከዚያን ጊዜው ዋጋ 0.02% ይከፍላሉ።' : 'Free margin is equity minus used margin. The exit fee estimate uses the current price. Closing costs 0.02% of the exit value.'}</Label>
            {account.marginWarning && <Label bold>{am ? 'የማርጂን ማስጠንቀቂያ' : 'Margin warning'}</Label>}
            {(leverage > 1 || wallet.positions.some(p => (p.leverage ?? 1) > 1)) && <Label muted size={12}>{marginRule(am)}</Label>}
          </GlassCard>
          {((advanced && !review) || stop !== undefined) && <RiskRing am={am} automatic={automaticExits} risk={estimateOrderRisk(asset, direction, q, stop, account.equity)} />}
          {automaticExitPending && !storageError && <Label muted>{am ? 'ራስ-ሰር መዝጊያ በማስቀመጥ ላይ…' : 'Saving automatic exit…'}</Label>}
          {automaticExitPending && !!storageError && <ErrorState message={storageError} retry={retrySave} />}
          {!automaticExitPending && !!(issue || error) && <ErrorState message={issue || error} />}
          <AppButton
            key={review ? 'confirm' : 'review'}
            label={am ? (review ? 'የልምምድ ትዕዛዙን ያረጋግጡ' : 'ትዕዛዝዎን ይመርምሩ') : (review ? 'Confirm virtual order' : 'Review order')}
            variant={direction === "sell" ? "danger" : "primary"}
            onPress={submit}
            busy={busy}
            disabled={!!automaticExitPending || !!issue || !ready || !active}
          />
          {review && (
            <AppButton
              label={am ? 'ትዕዛዝዎን ያስተካክሉ' : 'Edit order'}
              variant="secondary"
              disabled={busy}
              onPress={resetReview}
            />
          )}
        </>
      )}
    </Sheet>
  );
}
