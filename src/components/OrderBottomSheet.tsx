import React, { useRef, useState } from "react";
import { View } from "react-native";
import { Asset, money, price } from "../lib/market";
import { Direction, orderCost, Position, summary, validateOrder } from "../lib/simulator";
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
// Decimal keyboards can emit a comma. Never interpret pasted hex, exponents
// or mixed thousands separators as a number of units.
function decimal(input: string) {
  const value = input.trim().replace(',', '.');
  return /^(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN;
}

export function OrderBottomSheet({
  asset,
  direction,
  onClose,
  embedded = false,
  onInputFocus,
  onInputBlur,
  onPortfolio,
}: {
  asset: Asset;
  direction: Direction | null;
  onClose: () => void;
  embedded?: boolean;
  onInputFocus?: (offset: number) => void;
  onInputBlur?: () => void;
  onPortfolio?: () => void;
}) {
  const { wallet, trade, language } = useWorkspace();
  const { snapshot, ready, quotes } = useDemoMarket();
  const { colors } = useTheme();
  const [quantity, setQuantity] = useState("");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [planning, setPlanning] = useState(false);
  const [reason, setReason] = useState('');
  const [plannedExit, setPlannedExit] = useState('');
  const [loss, setLoss] = useState('');
  const [filled, setFilled] = useState<Position | null>(null);
  const [step, setStep] = useState({ direction, symbol: asset.symbol, review: false, error: "" });
  // A direction change keeps the draft but invalidates any earlier approval.
  const resetReview = () => setStep({ direction, symbol: asset.symbol, review: false, error: "" });
  const sameOrder = step.direction === direction && step.symbol === asset.symbol;
  if (!sameOrder) resetReview();
  const review = sameOrder && step.review;
  const error = sameOrder ? step.error : "";
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const fieldOffsets = useRef({ quantity: 0, sl: 0, tp: 0, reason: 0, plannedExit: 0, loss: 0 });
  const q = decimal(quantity);
  const stop = sl.trim() ? decimal(sl) : undefined;
  const target = tp.trim() ? decimal(tp) : undefined;
  const lossLimit = loss.trim() ? decimal(loss) : undefined;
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
    if (!ready || !direction || submitting.current) return;
    try {
      validateOrder(wallet, asset, direction, q, stop, target);
      if (plan && lossLimit !== undefined && (!Number.isFinite(lossLimit) || lossLimit <= 0))
        throw new Error('Enter a planned loss limit greater than zero or leave it blank.');
      if (!review) return setStep({ direction, symbol: asset.symbol, review: true, error: "" });
      // Lock synchronously, including two presses before React can render busy.
      submitting.current = true;
      setBusy(true);
      const position = await trade(asset, direction, q, stop, target, plan);
      setFilled(position);
    } catch (e) {
      submitting.current = false;
      setStep({ direction, symbol: asset.symbol, review: false, error: e instanceof Error ? e.message : "Could not place this order." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <OrderSurface
      embedded={embedded}
      visible={direction !== null}
      onClose={close}
      title={
        filled
          ? "Order placed"
          : `${direction === "buy" ? "Buy" : "Sell"} ${asset.symbol}`
      }
    >
      {filled ? (
        <>
          <Icon name="checkmark-circle" size={54} color={colors.sheetUp} />
          <Label size={23} bold>Practice order saved</Label>
          <Label>{filled.direction.toUpperCase()} · {filled.quantity} units of {filled.symbol}</Label>
          <Label bold>Filled at {filled.entry.toFixed(asset.precision)} {asset.symbol.split('/')[1]} · simulated</Label>
          <Label muted>Entry fee {money(filled.fee)} · Available {money(account.available)}</Label>
          <Label muted>Targets are reminders. In Portfolio, choose Close position, review both fees and tap Confirm close when ready.</Label>
          {onPortfolio && <AppButton label="View open position" onPress={() => { close(); onPortfolio(); }} />}
          <CashExplainer position={filled} />
          <AppButton label="Back to workspace" variant="secondary" onPress={close} />
        </>
      ) : (
        <>
          {!embedded && <><Badge>VIRTUAL ORDER · NO REAL MONEY</Badge>
          <Row>
            <Label muted>Current simulated price</Label>
            <Label size={24} bold>
              {price(asset)} {asset.symbol.split('/')[1]}
            </Label>
          </Row>
          <Label muted size={11}>SIMULATED · {new Date(snapshot.asOf).toISOString().slice(11, 19)} UTC</Label></>}
          {review ? (
            <GlassCard>
              <Label bold>Review your order</Label>
              <Label>
                {direction?.toUpperCase()} · {q} units · {asset.symbol}
              </Label>
              <Label bold>Current quote {price(asset)} {asset.symbol.split('/')[1]}</Label>
              <Label muted>
                Stop loss {sl.trim() || "None"} · Take profit {tp.trim() || "None"}
              </Label>
              {plan && <>
                <Label bold>Plan at entry</Label>
                {!!plan.reason && <Label>{plan.reason}</Label>}
                {!!plan.plannedExit && <Label>Planned exit · {plan.plannedExit}</Label>}
                {plan.lossLimit !== undefined && <Label>Loss limit · {money(plan.lossLimit)} (manual)</Label>}
              </>}
              <Label muted size={12}>
                The demo price can move during review. Your order fills at the
                current simulated quote when confirmed. Close manually in Portfolio.
              </Label>
            </GlassCard>
          ) : (
            <>
              <View onLayout={event => { fieldOffsets.current.quantity = event.nativeEvent.layout.y; }}><AppInput
                label="Quantity (units)"
                keyboardType="decimal-pad"
                value={quantity}
                onFocus={() => onInputFocus?.(fieldOffsets.current.quantity)}
                onBlur={onInputBlur}
                onChangeText={value => { setQuantity(value); resetReview(); }}
                placeholder={asset.price > 100 ? "0.01" : "100"}
              /></View>
              <Row style={{ flexWrap: 'wrap', gap: 8 }}>
                <AppButton compact variant="secondary" label="25% funds" onPress={() => allocateFunds(0.25)} />
                <AppButton compact variant="secondary" label="50% funds" onPress={() => allocateFunds(0.5)} />
              </Row>
              <Label muted size={13}>{language === 'am'
                ? 'እነዚህ የዋጋ ግቦች ናቸው። ግብይቱ በራሱ አይዘጋም። በፖርትፎሊዮ ውስጥ እርስዎ ይዝጉት።'
                : 'These targets are reminders. Close the trade yourself in Portfolio.'}</Label>
              <View onLayout={event => { fieldOffsets.current.sl = event.nativeEvent.layout.y; }}><AppInput
                label="Stop loss (optional)"
                keyboardType="decimal-pad"
                value={sl}
                onFocus={() => onInputFocus?.(fieldOffsets.current.sl)}
                onBlur={onInputBlur}
                onChangeText={value => { setSl(value); resetReview(); }}
                placeholder="Price level"
              /></View>
              <View onLayout={event => { fieldOffsets.current.tp = event.nativeEvent.layout.y; }}><AppInput
                label="Take profit (optional)"
                keyboardType="decimal-pad"
                value={tp}
                onFocus={() => onInputFocus?.(fieldOffsets.current.tp)}
                onBlur={onInputBlur}
                onChangeText={value => { setTp(value); resetReview(); }}
                placeholder="Price level"
              /></View>
              <AppButton compact variant="secondary" label={planning ? "Omit plan" : "Add a plan (optional)"} onPress={() => { setPlanning(!planning); resetReview(); }} />
              {planning && <>
                <Label muted size={12}>Your quantity and plan are saved on this device at entry. These reminders never close the position.</Label>
                <View onLayout={event => { fieldOffsets.current.reason = event.nativeEvent.layout.y; }}>
                  <AppInput label="Why this trade?" value={reason} maxLength={280} multiline onChangeText={value => { setReason(value); resetReview(); }}
                    onFocus={() => onInputFocus?.(fieldOffsets.current.reason)} onBlur={onInputBlur} />
                </View>
                <View onLayout={event => { fieldOffsets.current.plannedExit = event.nativeEvent.layout.y; }}>
                  <AppInput label="Planned exit" value={plannedExit} placeholder="Price level or condition" maxLength={280} multiline onChangeText={value => { setPlannedExit(value); resetReview(); }}
                    onFocus={() => onInputFocus?.(fieldOffsets.current.plannedExit)} onBlur={onInputBlur} />
                </View>
                <View onLayout={event => { fieldOffsets.current.loss = event.nativeEvent.layout.y; }}>
                  <AppInput label="Planned loss limit (USD)" keyboardType="decimal-pad" value={loss} onChangeText={value => { setLoss(value); resetReview(); }}
                    onFocus={() => onInputFocus?.(fieldOffsets.current.loss)} onBlur={onInputBlur} />
                </View>
              </>}
            </>
          )}
          <GlassCard>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>Available virtual funds</Label>
              <Label bold>{money(account.available)}</Label>
            </Row>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>Order collateral · 1:1</Label>
              <Label>{Number.isFinite(collateral) ? money(collateral) : "—"}</Label>
            </Row>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>Entry fee · 0.02%</Label>
              <Label>{Number.isFinite(fee) ? money(fee) : "—"}</Label>
            </Row>
            {review && <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Label muted>Available after entry</Label>
              <Label bold>{required > account.available ? "Insufficient funds" : money(account.available - required)}</Label>
            </Row>}
            <Label muted size={11}>Closing also costs 0.02% of the exit value.</Label>
          </GlassCard>
          {!!error && <ErrorState message={error} />}
          <RiskRing risk={estimateOrderRisk(asset, direction ?? 'buy', q, stop, account.equity)} />
          <AppButton
            label={review ? "Confirm virtual order" : "Review order"}
            variant={direction === "sell" ? "danger" : "primary"}
            onPress={submit}
            busy={busy}
            disabled={!ready}
          />
          {review && (
            <AppButton
              label="Edit order"
              variant="secondary"
              disabled={busy}
              onPress={resetReview}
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
