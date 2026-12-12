import React, { useRef, useState } from "react";
import { View } from "react-native";
import { Asset, money, price } from "../lib/market";
import { Direction, orderCost, Position, summary, validateOrder } from "../lib/simulator";
import { useDemoMarket } from '../lib/demoMarketProvider';
import { useWorkspace } from "../lib/workspace";
import { useTheme } from "../lib/theme";
import { estimateOrderRisk } from '../lib/orderRisk';
import { RiskRing } from './RiskRing';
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
  const { wallet, trade } = useWorkspace();
  const { snapshot, ready, quotes } = useDemoMarket();
  const { colors } = useTheme();
  const [quantity, setQuantity] = useState("");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [filled, setFilled] = useState<Position | null>(null);
  const [step, setStep] = useState({ direction, review: false, error: "" });
  // A direction change keeps the draft but invalidates any earlier approval.
  const resetReview = () => setStep({ direction, review: false, error: "" });
  if (step.direction !== direction) resetReview();
  const review = step.direction === direction && step.review;
  const error = step.direction === direction ? step.error : "";
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const fieldOffsets = useRef({ quantity: 0, sl: 0, tp: 0 });
  const q = decimal(quantity);
  const stop = sl.trim() ? decimal(sl) : undefined;
  const target = tp.trim() ? decimal(tp) : undefined;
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
    onClose();
  };
  const submit = async () => {
    if (!ready || !direction || submitting.current) return;
    try {
      validateOrder(wallet, asset, direction, q, stop, target);
      if (!review) return setStep({ direction, review: true, error: "" });
      // Lock synchronously, including two presses before React can render busy.
      submitting.current = true;
      setBusy(true);
      const position = await trade(asset, direction, q, stop, target);
      setFilled(position);
    } catch (e) {
      submitting.current = false;
      setStep({ direction, review: false, error: e instanceof Error ? e.message : "Could not place this order." });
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
          {onPortfolio && <AppButton label="View position" onPress={() => { close(); onPortfolio(); }} />}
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
                onChangeText={setQuantity}
                placeholder={asset.price > 100 ? "0.01" : "100"}
              /></View>
              <Row style={{ flexWrap: 'wrap', gap: 8 }}>
                <AppButton compact variant="secondary" label="25% funds" onPress={() => allocateFunds(0.25)} />
                <AppButton compact variant="secondary" label="50% funds" onPress={() => allocateFunds(0.5)} />
              </Row>
              <View onLayout={event => { fieldOffsets.current.sl = event.nativeEvent.layout.y; }}><AppInput
                label="Stop loss (optional)"
                keyboardType="decimal-pad"
                value={sl}
                onFocus={() => onInputFocus?.(fieldOffsets.current.sl)}
                onBlur={onInputBlur}
                onChangeText={setSl}
                placeholder="Price level"
              /></View>
              <View onLayout={event => { fieldOffsets.current.tp = event.nativeEvent.layout.y; }}><AppInput
                label="Take profit (optional)"
                keyboardType="decimal-pad"
                value={tp}
                onFocus={() => onInputFocus?.(fieldOffsets.current.tp)}
                onBlur={onInputBlur}
                onChangeText={setTp}
                placeholder="Price level"
              /></View>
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
