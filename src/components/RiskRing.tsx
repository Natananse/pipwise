import React from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTradeColors } from '../lib/theme';
import { money } from '../lib/market';
import { formatRisk, type OrderRisk } from '../lib/orderRisk';
import { Label } from './design';

const reasonsAm: Record<string, string> = {
  'Enter a size to estimate risk': 'ኪሳራውን ለመገመት መጠን ያስገቡ።',
  'Add a stop target to estimate risk': 'ኪሳራውን ለመገመት የኪሳራ ገደብ ያስገቡ።',
  'Waiting for a valid quote': 'ትክክለኛ ዋጋ በመጠበቅ ላይ',
  'Stop target must be on the loss side': 'የኪሳራ ገደቡ ለግዢ ከመግቢያ ዋጋው በታች፣ ለሽያጭ ደግሞ በላይ መሆን አለበት።',
  'Price unavailable · equity unknown': 'ዋጋው ስላልተገኘ የሂሳቡን ዋጋ ማስላት አልተቻለም።',
  'No positive virtual equity': 'የልምምድ ሂሳብዎ ዋጋ ዜሮ ወይም ከዜሮ በታች ነው።',
};

export function RiskRing({ risk, am = false, automatic = false }: { risk: OrderRisk; am?: boolean; automatic?: boolean }) {
  const ready = 'percent' in risk;
  const percent = formatRisk(ready ? risk.percent : null);
  const c = useTradeColors();
  const color = ready ? ({ green: c.accent, amber: c.average, red: c.down } as const)[risk.band] : c.sub;
  const circumference = 2 * Math.PI * 23;
  const title = am ? 'በኪሳራ ገደቡ ላይ ቢዘጉ' : 'Risk at stop target';
  const estimate = ready
    ? am ? `${money(risk.amount)} · ከሂሳብዎ ዋጋ ${percent} ክፍያዎችን ጨምሮ` : `${money(risk.amount)} · ${percent} of equity, including fees`
    : am ? reasonsAm[risk.reason] ?? 'ኪሳራውን መገመት አልተቻለም።' : risk.reason;
  const reminder = automatic
    ? am ? 'ዋጋው ገደቡን ሊያልፍ ይችላል። ኪሳራው ከግምቱ ሊበልጥ ይችላል።' : 'A price gap can increase the loss even with automatic exits.'
    : am ? 'ግብይቱን እርስዎ ይዝጉት። ኪሳራው ከግምቱ ሊበልጥ ይችላል።' : 'Close manually. Your loss can exceed this estimate.';
  const spoken = !ready ? estimate : am
    ? `${title}፣ ${estimate}። ${reminder}`
    : `Estimated loss at ${automatic ? 'automatic' : 'manual'} stop target ${money(risk.amount)}, ${percent} of equity including fees. ${reminder}`;
  return <View accessible accessibilityLabel={spoken} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
    <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={56} height={56} viewBox="0 0 56 56" style={{ position: 'absolute' }} aria-hidden><Circle cx={28} cy={28} r={23} stroke={c.border} strokeWidth={4} fill="none" /><Circle cx={28} cy={28} r={23} stroke={color} strokeWidth={4} fill="none" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - (ready ? Math.min(1, risk.percent / 100) : 0))} transform="rotate(-90 28 28)" strokeLinecap="round" /></Svg>
      <Label bold size={10} color={color}>{percent}</Label>
    </View>
    <View style={{ flex: 1, gap: 4 }}><Label bold size={14}>{title}</Label><Label muted size={12}>{estimate}</Label><Label muted size={12}>{reminder}</Label></View>
  </View>;
}
