import React, { useState } from 'react';
import { View } from 'react-native';
import { money } from '../lib/market';
import type { Position, Wallet } from '../lib/simulator';
import { positionSize } from '../lib/tradeLabels';
import { cashDetails } from '../lib/walkthrough';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { useWorkspace } from '../lib/workspace';
import { AppButton, Label, Sheet } from './design';
import { LessonTip } from './LessonTip';

export function CashExplainer({ position, tutorial }: { position: Position; tutorial?: Wallet }) {
  const { wallet, language } = useWorkspace();
  const am = language === 'am';
  const title = am ? 'ገንዘቤ ለምን ቀነሰ?' : 'What happened to my cash?';
  const { quotes } = useDemoMarket();
  const [visible, setVisible] = useState(false);
  const info = cashDetails(tutorial ?? wallet, position, quotes);
  const entryFee = `$${Number(info.fee.toPrecision(10))}`;
  return <View>
    <AppButton variant="secondary" label={title} onPress={() => setVisible(true)} />
    <Sheet title={title} visible={visible} closeLabel={am ? 'ዝጋ' : undefined} onClose={() => setVisible(false)}>
      <Label bold>{position.symbol} · {am ? (tutorial ? 'የመመሪያ ሂሳብ' : 'የልምምድ ሂሳብ') : tutorial ? 'Tutorial wallet' : 'Practice wallet'}</Label>
      <Label muted>{positionSize(position, am)}</Label>
      <Label>{am
        ? `ለግብይትዎ ${money(info.collateral)} ተይዟል። ግብይቱን ሲዘጉ ይህ ገንዘብ ይለቀቃል። የመክፈቻ ክፍያው ${entryFee} ተከፍሏል።`
        : `Your order set aside ${money(info.collateral)} as margin. Closing releases this capital. The opening fee of ${entryFee} has already been paid.`}</Label>
      <Label bold>{am ? 'ሁሉንም ክፍት ግብይቶች ጨምሮ' : 'Across all open positions'}</Label>
      <Label>{am ? 'ያለዎት ገንዘብ' : 'Available cash'} {money(info.available)}{'\n'}+ {am ? 'የተያዘ ገንዘብ' : 'Reserved capital'} {money(info.reserved)}{'\n'}+ {am ? 'ከክፍያ በፊት ያለ ትርፍና ኪሳራ' : 'Open P&L before fees'} {money(info.unrealized)}</Label>
      <Label bold size={20}>{am ? 'የሂሳብ ዋጋ' : 'Equity'} {info.equity === null ? (am ? '· ዋጋ አልተገኘም' : '· Price unavailable') : money(info.equity)}</Label>
      <Label>{am ? 'ነጻ ማርጂን' : 'Free margin'} {money(info.freeMargin)} · {am ? 'ከሂሳብ ዋጋ የተያዘው ማርጂን ሲቀነስ' : 'Equity minus used margin'}</Label>
      <Label muted>{am ? 'እያንዳንዱ መጠን ተጠጋግቶ ይታያል። የመዝጊያ ክፍያው ግብይቱን ሲዘጉ አንድ ጊዜ ብቻ ይከፈላል። የልምምድ ገንዘብ ማውጣት አይቻልም።' : 'Every value is rounded separately. The closing fee is charged once, when the trade closes. Virtual funds cannot be withdrawn.'}</Label>
      {[67, 68, 71, 73].map(number => <LessonTip key={number} number={number} beforeNavigate={() => setVisible(false)} />)}
      <AppButton label={am ? 'ገብቶኛል' : 'Got it'} onPress={() => setVisible(false)} />
    </Sheet>
  </View>;
}
