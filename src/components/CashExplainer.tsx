import React, { useState } from 'react';
import { View } from 'react-native';
import { money } from '../lib/market';
import type { Position, Wallet } from '../lib/simulator';
import { cashDetails } from '../lib/walkthrough';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { useWorkspace } from '../lib/workspace';
import { AppButton, Label, Sheet } from './design';
import { LessonTip } from './LessonTip';

export function CashExplainer({ position, tutorial }: { position: Position; tutorial?: Wallet }) {
  const { wallet } = useWorkspace();
  const { quotes } = useDemoMarket();
  const [visible, setVisible] = useState(false);
  const info = cashDetails(tutorial ?? wallet, position, quotes);
  return <View>
    <AppButton variant="secondary" label="What happened to my cash?" onPress={() => setVisible(true)} />
    <Sheet title="What happened to my cash?" visible={visible} onClose={() => setVisible(false)}>
      <Label bold>{position.symbol} · {tutorial ? 'Tutorial' : 'Practice'} wallet</Label>
      <Label>Your order set aside {money(info.collateral)}. Closing releases this capital. The opening fee of ${info.fee.toFixed(5)} has already been paid.</Label>
      <Label bold>Across all open positions</Label>
      <Label>Available cash {money(info.available)}{'\n'}+ Reserved capital {money(info.reserved)}{'\n'}+ Open P&amp;L before fees {money(info.unrealized)}</Label>
      <Label bold size={20}>Equity {info.equity === null ? '· Price unavailable' : money(info.equity)}</Label>
      <Label muted>Every value is rounded separately. The closing fee is charged once, when you close manually. Virtual funds cannot be withdrawn.</Label>
      {[67, 68, 71, 73].map(number => <LessonTip key={number} number={number} beforeNavigate={() => setVisible(false)} />)}
      <AppButton label="Got it" onPress={() => setVisible(false)} />
    </Sheet>
  </View>;
}
