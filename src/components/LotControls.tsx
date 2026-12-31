import React from 'react';
import { View } from 'react-native';
import { contractFor } from '../lib/contracts';
import { type Asset, money } from '../lib/market';
import { type Direction, validateOrder } from '../lib/simulator';
import { contractLabel, orderError, positionSize, readLots } from '../lib/tradeLabels';
import { AppInput, Chip, IconButton, Label, Row } from './design';

const wrap = { flexWrap: 'wrap', justifyContent: 'flex-start', gap: 6 } as const;
type Market = { symbol: string; am: boolean };

export function LotControls({ symbol, am, value, onChange }: Market & { value: string; onChange: (text: string) => void }) {
  const { step, minLots } = contractFor(symbol);
  const { lots, quantity } = readLots(symbol, value);
  const presets = step === 0.01 ? [0.01, 0.05, 0.10, 1] : [minLots, 0.5, 1];
  const increment = (direction: number) => {
    const next = Number.isFinite(quantity) ? Math.max(minLots, lots + direction * step) : minLots;
    onChange(next.toFixed(2));
  };
  return <View style={{ gap: 8 }}>
    <Row style={{ alignItems: 'flex-end', gap: 6 }}>
      <IconButton name="remove" label={am ? 'ሎት ቀንስ' : 'Decrease lot size'} onPress={() => increment(-1)} />
      <View style={{ flex: 1 }}>
        <AppInput label={am ? 'የሎት መጠን' : 'Lot size'} value={value} keyboardType="decimal-pad" maxLength={24}
          selectTextOnFocus onChangeText={onChange} style={{ textAlign: 'center' }} />
      </View>
      <IconButton name="add" label={am ? 'ሎት ጨምር' : 'Increase lot size'} onPress={() => increment(1)} />
    </Row>
    <Row style={wrap}>{presets.map(size => <Chip key={size} label={size.toFixed(2)}
      selected={size === lots} onPress={() => onChange(size.toFixed(2))} />)}</Row>
    <Label muted size={12}>{contractLabel(symbol, am)}</Label>
    {!Number.isFinite(quantity) && <View accessibilityRole="alert"><Label bold size={13}>{am
      ? 'ቢያንስ ' + minLots + ' ሎት ያስገቡ። በ' + step + ' እየጨመሩ ይምረጡ።'
      : 'Enter at least ' + minLots + ' lots in steps of ' + step + '.'}</Label></View>}
  </View>;
}

export function Leverage({ symbol, am, value, onChange }: Market & { value: number; onChange: (value: number) => void }) {
  return <View style={{ gap: 8 }}>
    <Label bold size={13}>{am ? 'ሌቨሬጅ' : 'Leverage'}</Label>
    <Row style={wrap}>{contractFor(symbol).leverages.map(factor =>
      <Chip key={factor} label={'1:' + factor} selected={factor === value} onPress={() => onChange(factor)} />)}</Row>
    <Label muted size={12}>{am ? 'ለተመሳሳይ መጠን ሌቨሬጅ ማርጂንን ይቀይራል። ክፍያና የዋጋ ለውጥ ውጤት ግን አይቀየሩም።'
      : 'At the same lot size, leverage changes the margin you set aside. Fees and profit or loss stay the same.'}</Label>
  </View>;
}

/** Replay and challenge use their isolated cash and full notional for each simulated order. */
export function fixedPreview(asset: Asset, side: Direction | undefined, quantity: number, cash: number, am: boolean,
  stop?: number, target?: number) {
  if (!side || !Number.isFinite(quantity)) return null;
  try {
    return validateOrder({ cash, positions: [], history: [] }, asset, side, quantity, stop, target);
  } catch (e) { return { error: orderError(e, am) }; }
}

export function LockedLeverage({ am, preview, symbol, quantity }: Market & { preview?: ReturnType<typeof fixedPreview>; quantity?: number }) {
  return <>
    <Label muted size={13}>{am ? 'ሌቨሬጅ በ1:1 ተቆልፏል። ውጤቶችን ለማነጻጸር ይህ ልምምድ ሙሉውን ዋጋ ይይዛል።'
    : 'Leverage locked at 1:1. This exercise reserves the full exposure so results remain comparable.'}</Label>
    {quantity !== undefined && Number.isFinite(quantity) && <Label bold>{positionSize({ symbol, quantity }, am)}</Label>}
    {preview && ('error' in preview
      ? <View accessibilityRole="alert"><Label bold>{preview.error}</Label></View>
      : <Label>{am ? 'የማርጂን ግምት' : 'Estimated margin'} {money(preview.margin)} · {am ? 'የመክፈቻ ክፍያ' : 'Entry fee'} {money(preview.fee)}</Label>)}
  </>;
}
