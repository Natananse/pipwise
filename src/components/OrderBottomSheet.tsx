import React, { useLayoutEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { Asset, money, price } from "../lib/market";
import { Direction, orderCost, Position, summary, validateOrder, type Wallet } from "../lib/simulator";
import { lightHaptic } from '../lib/haptics';
import { practiceNumber } from '../lib/practiceNumber';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { useWorkspace } from "../lib/workspace";
import { useTheme } from "../lib/theme";
import { estimateOrderRisk } from '../lib/orderRisk';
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
const orderErrorsAm: Record<string, string> = {
  'Enter a quantity greater than zero.': 'ከዜሮ በላይ የሆነ መጠን ያስገቡ።',
  'Enter a trade size within the supported range.': 'መጠኑ ከተፈቀደው ወሰን ውጭ ነው። ሌላ መጠን ያስገቡ።',
  'Insufficient virtual funds. Reduce your quantity.': 'የልምምድ ገንዘብዎ አይበቃም። መጠኑን ይቀንሱ።',
  'Stop loss must be below a buy entry or above a sell entry.': 'የኪሳራ ገደቡ ሲገዙ ከመግቢያ ዋጋው በታች፣ ሲሸጡ ደግሞ በላይ መሆን አለበት።',
  'Take profit must be above a buy entry or below a sell entry.': 'የትርፍ ግቡ ሲገዙ ከመግቢያ ዋጋው በላይ፣ ሲሸጡ ደግሞ በታች መሆን አለበት።',
  'Enter a planned loss limit greater than zero or leave it blank.': 'ከዜሮ በላይ የሆነ የኪሳራ ገደብ ያስገቡ ወይም ባዶ ይተዉት።',
  'Could not save this trade. Your positions are unchanged. Check device storage and try again.': 'ግብይቱ አልተቀመጠም። ክፍት ግብይቶችዎ አልተለወጡም። የመሣሪያዎን ማከማቻ አረጋግጠው እንደገና ይሞክሩ።',
};

function draft(direction: Direction | null, symbol: string, error = '') {
  return { direction, symbol, reviewedWallet: null as Wallet | null, error };
}

export function OrderBottomSheet({
  asset,
  direction,
  onClose,
  embedded = false,
  onInputFocus,
  onInputBlur,
  onPortfolio,
  onSaving,
  onStepChange,
  active = true,
}: {
  asset: Asset;
  direction: Direction | null;
  onClose: () => void;
  embedded?: boolean;
  onInputFocus?: (offset: number) => void;
  onInputBlur?: () => void;
  onPortfolio?: () => void;
  onSaving?: (busy: boolean) => void;
  onStepChange?: () => void;
  active?: boolean;
}) {
  const { wallet, trade, language, preferences } = useWorkspace();
  const { snapshot, ready, quotes } = useDemoMarket();
  const { colors } = useTheme();
  const am = language === 'am';
  const side = direction === 'buy' ? (am ? 'ይግዙ' : 'Buy') : (am ? 'ይሽጡ' : 'Sell');
  const [advanced, setAdvanced] = useState(() => preferences?.experience !== 'Complete beginner');
  const [quantity, setQuantity] = useState("");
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
  const review = sameOrder && step.reviewedWallet !== null && (busy || (active && ready && step.reviewedWallet === wallet));
  const error = sameOrder ? step.error : '';
  if (!sameOrder || (step.reviewedWallet && !review)) setStep(draft(direction, asset.symbol));
  const resetReview = () => {
    approval.current = null;
    setStep(draft(direction, asset.symbol));
  };

  // Only the visible, committed review may confirm. A delayed press from a
  // previous sheet or tab must never place an order, even after switching back.
  useLayoutEffect(() => {
    if (!review || busy) return;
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
  }, [busy, review, step]);
  const fieldOffsets = useRef({ quantity: 0, sl: 0, tp: 0, reason: 0, plannedExit: 0, loss: 0 });
  const q = practiceNumber(quantity);
  const stop = sl.trim() ? practiceNumber(sl) : undefined;
  const target = tp.trim() ? practiceNumber(tp) : undefined;
  const lossLimit = loss.trim() ? practiceNumber(loss) : undefined;
  const plan = planning && (reason.trim() || plannedExit.trim() || loss.trim())
    ? { reason: reason.trim(), plannedExit: plannedExit.trim(), lossLimit } : undefined;
  const { collateral, fee, required } = orderCost(asset, q);
  const account = summary(wallet, quotes);
  const allocateFunds = (fraction: number) => {
    const max = account.available * fraction / orderCost(asset, 1).required;
    setQuantity(String(Math.floor(max * 100000) / 100000));
    resetReview();
  };
  const close = () => {
    if (busy) return;
    submitting.current = false;
    setFilled(null);
    resetReview();
    setQuantity("");
    setSl("");
    setTp("");
    setPlanning(false); setReason(''); setPlannedExit(''); setLoss('');
    onClose();
  };
  const submit = async () => {
    if (!active || !ready || !direction || submitting.current || (review && approval.current !== step)) return;
    if (AppState.currentState === 'inactive' || AppState.currentState === 'background') return;
    let position: Position;
    try {
      validateOrder(wallet, asset, direction, q, stop, target);
      if (plan && lossLimit !== undefined && (!Number.isFinite(lossLimit) || lossLimit <= 0))
        throw new Error('Enter a planned loss limit greater than zero or leave it blank.');
      if (!review) {
        setStep({ ...draft(direction, asset.symbol), reviewedWallet: wallet });
        onStepChange?.();
        return;
      }
      // Lock synchronously, including two presses before React can render busy.
      approval.current = null;
      submitting.current = true;
      setBusy(true);
      onSaving?.(true);
      position = await trade(asset, direction, q, stop, target, plan);
    } catch (e) {
      submitting.current = false;
      const message = e instanceof Error ? e.message : "Could not place this order.";
      setStep(draft(direction, asset.symbol, am ? orderErrorsAm[message] ?? 'ግብይቱ አልተሳካም። እንደገና ይሞክሩ።' : message));
      if (stop !== undefined || target !== undefined || plan) setAdvanced(true);
      onStepChange?.();
      return;
    } finally {
      if (review) {
        setBusy(false);
        onSaving?.(false);
      }
    }
    setFilled(position);
    onStepChange?.();
    lightHaptic();
  };
  const none = am ? 'የለም' : 'None';
  const targets = `${am ? 'የኪሳራ ገደብ' : 'Stop loss'} ${sl.trim() || none} · ${am ? 'የትርፍ ግብ' : 'Take profit'} ${tp.trim() || none}`;
  const quote = `${price(asset)} ${asset.symbol.split('/')[1]}`;
  const isOpen = filled && wallet.positions.some(position => position.id === filled.id);
  return (
    <OrderSurface
      embedded={embedded}
      visible={direction !== null}
      onClose={close}
      title={filled ? (am ? 'ትዕዛዙ ተፈጽሟል' : 'Order placed') : `${side} ${asset.symbol}`}
    >
      {filled ? (
        <>
          <Icon name="checkmark-circle" size={54} color={colors.sheetUp} />
          <Label size={20} bold>{am ? 'የልምምድ ትዕዛዝዎ ተቀምጧል' : 'Practice order saved'}</Label>
          <Label>{am ? (filled.direction === 'buy' ? 'ግዢ' : 'ሽያጭ') : filled.direction.toUpperCase()} · {filled.quantity} {am ? 'አሃድ' : 'units of'} {filled.symbol}</Label>
          <Label bold>{am ? 'የተፈጸመበት የልምምድ ዋጋ' : 'Filled at'} {filled.entry.toFixed(asset.precision)} {filled.symbol.split('/')[1]}{!am && ' · simulated'}</Label>
          <Label muted>{am ? 'የመክፈቻ ክፍያ' : 'Entry fee'} {money(filled.fee)} · {am ? 'ያለዎት ገንዘብ' : 'Available'} {money(account.available)}</Label>
          {isOpen && <Label muted>{am ? 'ግቦቹ ለማስታወሻ ብቻ ናቸው። ግብይቱን ለመዝጋት ፖርትፎሊዮ ውስጥ ሁለቱንም ክፍያዎች ይመልከቱና መዝጋቱን ያረጋግጡ።' : 'Targets are reminders. In Portfolio, choose Close position, review both fees and tap Confirm close when ready.'}</Label>}
          {isOpen && onPortfolio && <AppButton label={am ? 'ክፍቱን ግብይት ይመልከቱ' : 'View open position'} onPress={() => { close(); onPortfolio(); }} />}
          {isOpen && <CashExplainer position={filled} />}
          <AppButton label={am ? 'ወደ ልምምድ ይመለሱ' : 'Back to workspace'} variant="secondary" onPress={close} />
        </>
      ) : (
        <>
          {!!error && <ErrorState message={error} />}
          {!embedded && <Badge>{am ? 'ይህ ግብይት በልምምድ ገንዘብ ብቻ ይፈጸማል' : 'VIRTUAL ORDER · NO REAL MONEY'}</Badge>}
          {!review && <Row style={{ flexWrap: 'wrap' }}>
            <Label muted>{am ? 'ወቅታዊ የልምምድ ዋጋ' : 'Current simulated price'}</Label>
            <Label size={18} bold>{quote}</Label>
          </Row>}
          {!embedded && <Label muted size={11}>{new Date(snapshot.asOf).toISOString().slice(11, 19)} UTC</Label>}
          {review ? (
            <GlassCard style={{ padding: 16, gap: 8 }}>
              <Label bold>{am ? 'ትዕዛዝዎን ይመርምሩ' : 'Review your order'}</Label>
              <Label>{side.toUpperCase()} · {q} {am ? 'አሃድ' : 'units'} · {asset.symbol}</Label>
              <Label bold>{am ? 'ወቅታዊ ዋጋ' : 'Current quote'} {quote}</Label>
              <Label muted>{targets}</Label>
              {plan && <>
                <Label bold>{am ? 'የመግቢያ ዕቅድ' : 'Plan at entry'}</Label>
                {!!plan.reason && <Label>{plan.reason}</Label>}
                {!!plan.plannedExit && <Label>{am ? 'የመውጫ ዕቅድ' : 'Planned exit'} · {plan.plannedExit}</Label>}
                {plan.lossLimit !== undefined && <Label>{am ? 'የኪሳራ ገደብ' : 'Loss limit'} · {money(plan.lossLimit)} {am ? '(በእጅ)' : '(manual)'}</Label>}
              </>}
              <Label muted size={12}>{am
                ? 'ዋጋው ሊለወጥ ይችላል። ትዕዛዙ ሲያረጋግጡት ባለው የልምምድ ዋጋ ይፈጸማል። በፖርትፎሊዮ ውስጥ እርስዎ ይዝጉት።'
                : 'Prices can move during review. Your order fills at the current simulated quote when confirmed. Close manually in Portfolio.'}</Label>
            </GlassCard>
          ) : (
            <>
              <View onLayout={event => { fieldOffsets.current.quantity = event.nativeEvent.layout.y; }}><AppInput
                label={am ? 'መጠን (በአሃድ)' : 'Quantity (units)'}
                keyboardType="decimal-pad"
                value={quantity}
                onFocus={() => onInputFocus?.(fieldOffsets.current.quantity)}
                onBlur={onInputBlur}
                onChangeText={value => { setQuantity(value); resetReview(); }}
                placeholder={asset.price > 100 ? "0.01" : "100"}
              /></View>
              <Row style={{ flexWrap: 'wrap', gap: 8 }}>
                <AppButton compact variant="secondary" label={am ? 'ከገንዘቤ 25%' : '25% funds'} onPress={() => allocateFunds(0.25)} />
                <AppButton compact variant="secondary" label={am ? 'ከገንዘቤ 50%' : '50% funds'} onPress={() => allocateFunds(0.5)} />
              </Row>
              <AppButton variant="secondary" icon={advanced ? 'chevron-up' : 'chevron-down'}
                label={am ? (advanced ? 'ግቦችንና ዕቅድን ደብቅ' : 'ግቦችና ዕቅድ (አማራጭ)') : (advanced ? 'Hide targets and plan' : 'Targets and plan (optional)')}
                onPress={() => setAdvanced(value => !value)} />
              {!advanced && (stop !== undefined || target !== undefined || plan) && <Label muted>{targets}{plan && (am ? ' · ዕቅድ ታክሏል' : ' · Plan added')}</Label>}
              {advanced && <>
                <Label muted size={13}>{am
                  ? 'እነዚህ የዋጋ ግቦች ናቸው። ግብይቱ በራሱ አይዘጋም። በፖርትፎሊዮ ውስጥ እርስዎ ይዝጉት።'
                  : 'These targets are reminders. Close the trade yourself in Portfolio.'}</Label>
                <View onLayout={event => { fieldOffsets.current.sl = event.nativeEvent.layout.y; }}><AppInput
                  label={am ? 'የኪሳራ ገደብ (አማራጭ)' : 'Stop loss (optional)'}
                  keyboardType="decimal-pad"
                  value={sl}
                  onFocus={() => onInputFocus?.(fieldOffsets.current.sl)}
                  onBlur={onInputBlur}
                  onChangeText={value => { setSl(value); resetReview(); }}
                  placeholder={am ? 'ዋጋ' : 'Price level'}
                /></View>
                <View onLayout={event => { fieldOffsets.current.tp = event.nativeEvent.layout.y; }}><AppInput
                  label={am ? 'የትርፍ ግብ (አማራጭ)' : 'Take profit (optional)'}
                  keyboardType="decimal-pad"
                  value={tp}
                  onFocus={() => onInputFocus?.(fieldOffsets.current.tp)}
                  onBlur={onInputBlur}
                  onChangeText={value => { setTp(value); resetReview(); }}
                  placeholder={am ? 'ዋጋ' : 'Price level'}
                /></View>
                <AppButton compact variant="secondary" label={am ? (planning ? 'ዕቅዱን አስወግድ' : 'ዕቅድ ያክሉ (አማራጭ)') : planning ? 'Omit plan' : 'Add a plan (optional)'} onPress={() => { setPlanning(!planning); resetReview(); }} />
                {planning && <>
                  <Label muted size={12}>{am ? 'ግብይቱ ሲከፈት መጠኑና ዕቅድዎ በዚህ መሣሪያ ይቀመጣሉ። ግብይቱ በራሱ አይዘጋም።' : 'Your quantity and plan are saved on this device at entry. These reminders never close the position.'}</Label>
                  <View onLayout={event => { fieldOffsets.current.reason = event.nativeEvent.layout.y; }}>
                    <AppInput label={am ? 'ይህን ግብይት ለምን መረጡ?' : 'Why this trade?'} value={reason} maxLength={280} multiline onChangeText={value => { setReason(value); resetReview(); }}
                      onFocus={() => onInputFocus?.(fieldOffsets.current.reason)} onBlur={onInputBlur} />
                  </View>
                  <View onLayout={event => { fieldOffsets.current.plannedExit = event.nativeEvent.layout.y; }}>
                    <AppInput label={am ? 'የመውጫ ዕቅድ' : 'Planned exit'} value={plannedExit} placeholder={am ? 'ዋጋ ወይም ሁኔታ' : 'Price level or condition'} maxLength={280} multiline onChangeText={value => { setPlannedExit(value); resetReview(); }}
                      onFocus={() => onInputFocus?.(fieldOffsets.current.plannedExit)} onBlur={onInputBlur} />
                  </View>
                  <View onLayout={event => { fieldOffsets.current.loss = event.nativeEvent.layout.y; }}>
                    <AppInput label={am ? 'ያቀዱት የኪሳራ ገደብ (USD)' : 'Planned loss limit (USD)'} keyboardType="decimal-pad" value={loss} onChangeText={value => { setLoss(value); resetReview(); }}
                      onFocus={() => onInputFocus?.(fieldOffsets.current.loss)} onBlur={onInputBlur} />
                  </View>
                </>}
              </>}
            </>
          )}
          <GlassCard style={{ padding: 16, gap: 8 }}>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>{am ? 'ያለዎት የልምምድ ገንዘብ' : 'Available virtual funds'}</Label>
              <Label bold>{money(account.available)}</Label>
            </Row>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>{am ? 'የሚያዘው ገንዘብ · 1:1' : 'Order collateral · 1:1'}</Label>
              <Label>{Number.isFinite(collateral) ? money(collateral) : "—"}</Label>
            </Row>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>{am ? 'የመክፈቻ ክፍያ · 0.02%' : 'Entry fee · 0.02%'}</Label>
              <Label>{Number.isFinite(fee) ? money(fee) : "—"}</Label>
            </Row>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>{am ? 'የመዝጊያ ክፍያ ግምት' : 'Estimated exit fee'}</Label>
              <Label>{money(fee)}</Label>
            </Row>
            {review && <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>{am ? 'ከግብይቱ በኋላ የሚቀር' : 'Available after entry'}</Label>
              <Label bold>{required - account.available > Number.EPSILON * account.available
                ? (am ? 'ገንዘቡ አይበቃም' : 'Insufficient funds')
                : money(Math.max(0, account.available - required))}</Label>
            </Row>}
            <Label muted size={12}>{am ? 'ግምቱ በአሁኑ ዋጋ የተሰላ ነው። ሲዘጉ ከዚያን ጊዜው ዋጋ 0.02% ይከፍላሉ።' : 'Exit estimate uses the current price. You pay 0.02% of the exit value when you close.'}</Label>
          </GlassCard>
          {((advanced && !review) || stop !== undefined) && <RiskRing am={am} risk={estimateOrderRisk(asset, direction ?? 'buy', q, stop, account.equity)} />}
          <AppButton
            key={review ? 'confirm' : 'review'}
            label={am ? (review ? 'የልምምድ ትዕዛዙን ያረጋግጡ' : 'ትዕዛዝዎን ይመርምሩ') : (review ? 'Confirm virtual order' : 'Review order')}
            variant={direction === "sell" ? "danger" : "primary"}
            onPress={submit}
            busy={busy}
            disabled={!ready || !active}
          />
          {review && (
            <AppButton
              label={am ? 'ትዕዛዝዎን ያስተካክሉ' : 'Edit order'}
              variant="secondary"
              disabled={busy}
              onPress={() => { resetReview(); onStepChange?.(); }}
            />
          )}
        </>
      )}
    </OrderSurface>
  );
}

/** Reuses the same order content inside an already-presented native sheet. */
function OrderSurface({ embedded, visible, title, onClose, children }: {
  embedded: boolean; visible: boolean; title: string; onClose: () => void; children: React.ReactNode;
}) {
  if (embedded) return visible ? <View style={{ gap: 16 }}><Label size={22} bold>{title}</Label>{children}</View> : null;
  return <Sheet visible={visible} title={title} onClose={onClose}>{children}</Sheet>;
}
