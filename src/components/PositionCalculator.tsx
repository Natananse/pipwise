import React, { useState } from 'react';
import { contractFor } from '../lib/contracts';
import { money, price, type Asset } from '../lib/market';
import { calculatePositionSize } from '../lib/orderRisk';
import { practiceNumber } from '../lib/practiceNumber';
import type { Direction } from '../lib/simulator';
import { contractLabel, positionSize } from '../lib/tradeLabels';
import { AppInput, Chip, GlassCard, Label, Row, Sheet } from './design';
import { Leverage } from './LotControls';

const failuresAm: Record<string, string> = {
  'Current prices are required for all open positions.': 'የሁሉም ክፍት ግብይቶች ወቅታዊ ዋጋ ያስፈልጋል።',
  'Waiting for a valid quote': 'ትክክለኛ ዋጋ በመጠበቅ ላይ',
  'Enter a trade size within the supported range.': 'በተፈቀደው ወሰን ውስጥ ያለ መጠን ያስገቡ።',
  'Risk estimate unavailable': 'ኪሳራውን መገመት አልተቻለም።',
  'Enter a positive risk budget and stop distance.': 'ከዜሮ በላይ የኪሳራ በጀትና የዋጋ ርቀት ያስገቡ።',
  'The stop is outside the price range.': 'የማቆሚያ ዋጋው ከተፈቀደው ወሰን ውጭ ነው።',
  'Minimum lot exceeds your risk budget.': 'ዝቅተኛው ሎት ከኪሳራ በጀትዎ ይበልጣል።',
  'Not enough free margin for the minimum lot.': 'ለዝቅተኛው ሎት በቂ ነጻ ማርጂን የለም።',
};

type Props = { asset: Asset; am: boolean; freeMargin: number | null; onClose: () => void };
export function PositionCalculator({ asset, am, freeMargin, onClose }: Props) {
  const [budget, setBudget] = useState('');
  const [distance, setDistance] = useState('');
  const [side, setSide] = useState<Direction>();
  const [leverage, setLeverage] = useState(1);
  const result = side && budget.trim() && distance.trim()
    ? calculatePositionSize(asset, side, practiceNumber(budget), practiceNumber(distance), leverage, freeMargin)
    : null;
  const quote = asset.symbol.split('/')[1];
  return <Sheet visible title={am ? 'የሎት ማስያ' : 'Position size calculator'} onClose={onClose} closeLabel={am ? 'ዝጋ' : undefined}>
    <Label bold>{asset.symbol} · {price(asset)} {quote} · {am ? 'ልምምድ' : 'Simulated'}</Label>
    <Label>{am ? 'ነጻ ማርጂን' : 'Free margin'} {money(freeMargin)}</Label>
    <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      <Chip label={am ? 'ሽያጭ' : 'Sell'} selected={side === 'sell'} onPress={() => setSide('sell')} />
      <Chip label={am ? 'ግዢ' : 'Buy'} selected={side === 'buy'} onPress={() => setSide('buy')} />
    </Row>
    <AppInput label={am ? 'የኪሳራ በጀት (USD)' : 'Risk budget (USD)'} value={budget} keyboardType="decimal-pad" maxLength={24} onChangeText={setBudget} />
    <AppInput label={(am ? 'ከመግቢያ እስከ ማቆሚያ ርቀት' : 'Stop distance in price units') + ' (' + quote + ')'}
      value={distance} keyboardType="decimal-pad" maxLength={24} onChangeText={setDistance} />
    <Leverage symbol={asset.symbol} am={am} value={leverage} onChange={setLeverage} />
    <GlassCard style={{ gap: 8, padding: 16 }}>
      <Label muted size={12}>{contractLabel(asset.symbol, am)}</Label>
      {!result ? <Label>{am ? 'አቅጣጫ ይምረጡና ሁለቱን መጠኖች ያስገቡ።' : 'Choose a side and enter both amounts.'}</Label>
        : 'reason' in result ? <>
          <Label bold>{am ? failuresAm[result.reason] ?? 'ዋጋውንና ማርጂንዎን ያረጋግጡ።' : result.reason}</Label>
          <Label>{am ? 'ዝቅተኛ ሎት' : 'Minimum lot size'} · {contractFor(asset.symbol).minLots}</Label>
        </> : <>
          <Label bold size={18}>{positionSize({ ...result, symbol: asset.symbol, leverage }, am)}</Label>
          <Label>{am ? 'የማቆሚያ ዋጋ' : 'Stop price'} {Number(result.stop.toPrecision(12))} {quote}</Label>
          <Label>{am ? 'ማርጂን' : 'Margin'} {money(result.margin)} · {am ? 'የመክፈቻ ክፍያ' : 'Entry fee'} {money(result.fee)}</Label>
          <Label bold>{am ? 'ሁለቱን ክፍያዎች ጨምሮ የሚገመት ኪሳራ' : 'Estimated loss including both fees'} {money(result.risk)}</Label>
          {quote === 'JPY' && <Label muted>{am ? 'የየን ኪሳራ በማቆሚያው ዋጋ ወደ ዶላር ይቀየራል።' : 'The yen loss is converted to USD at the stop price.'}</Label>}
        </>}
    </GlassCard>
    <Label muted size={12}>{am ? 'ወደ ታች የተጠጋጋ ግምት ብቻ ነው። ትዕዛዝ አይልክም። የዋጋ ዝላይ ኪሳራውን ሊጨምር ይችላል።'
      : 'Rounded down to a valid lot step using the current quote and free margin. A price gap can increase the loss. This calculator cannot place an order.'}</Label>
  </Sheet>;
}
