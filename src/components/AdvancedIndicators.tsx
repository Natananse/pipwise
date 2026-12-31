import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { type Candle } from '../lib/market';
import { bollingerBands, closedIndicators } from '../lib/marketAnalysis';
import { useTheme } from '../lib/theme';
import { Icon, Label } from './design';

const studies = ['RSI', 'MACD', 'Bollinger Bands'] as const;
type Study = typeof studies[number];

export function AdvancedIndicators({ candles, precision, am, frame }: {
  candles: Candle[]; precision: number; am: boolean; frame: string;
}) {
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState<Partial<Record<Study, boolean>>>({});
  // The simulated market always appends the developing candle, even when paused.
  const closed = candles.slice(0, -1);
  const indicators = enabled.RSI || enabled.MACD ? closedIndicators(closed) : null;
  const bands = enabled['Bollinger Bands'] ? bollingerBands(closed) : null;
  const format = (n: number) => n.toFixed(precision + 1);
  const values = {
    RSI: indicators && indicators.rsi14.toFixed(1) + ' / 100',
    MACD: indicators && [format(indicators.macd), format(indicators.macdSignal), format(indicators.macdHistogram)].join('   /   '),
    'Bollinger Bands': bands && [bands.lower, bands.middle, bands.upper].map(n => n.toFixed(precision)).join('   /   '),
  };
  const explanation = {
    RSI: am ? 'ባለፉት 14 ሻማዎች የመጨመርና የመቀነስ ጥንካሬን ያወዳድሩ።' : 'Compare the strength of gains and losses over 14 bars. A high reading alone cannot predict a reversal.',
    MACD: am ? 'የ12 እና 26 ጊዜ አማካይ ልዩነት፣ የ9 ጊዜ አማካይና ልዩነታቸው።' : 'Line, signal and histogram. The line compares 12 and 26 period averages. The histogram measures its gap from the 9 period signal.',
    'Bollinger Bands': am ? 'የታችኛው፣ የ20 ሻማ አማካይና የላይኛው። ስፋቱ የዋጋ መለዋወጥን ያሳያል።' : 'Lower band, 20-bar mean and upper band. The bands sit two standard deviations from the mean. Wider bands show greater variation.',
  };
  return <View style={{ gap: 6 }}>
    <Label bold size={17}>{am ? 'የላቀ ልምምድ' : 'Advanced practice'} · {frame}</Label>
    <Label muted size={12}>{am ? 'የተዘጉ የልምምድ ሻማዎች ብቻ።' : 'Simulated data · completed candles only'}</Label>
    {studies.map(name => {
      const checked = !!enabled[name];
      const needed = name === 'Bollinger Bands' ? 20 : 60;
      return <View key={name} style={{ borderBottomWidth: 1, borderColor: colors.border, paddingBottom: 6, gap: 4 }}>
        <Pressable accessibilityRole="switch" accessibilityLabel={name} accessibilityState={{ checked }}
          onPress={() => setEnabled(previous => ({ ...previous, [name]: !previous[name] }))}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
          <Label bold>{name}</Label><Icon name={checked ? 'checkbox' : 'square-outline'} color={checked ? colors.primary : colors.sub} />
        </Pressable>
        {checked && <>
          <Label bold color={colors.primary}>{values[name] ?? (am ? `ቢያንስ ${needed} የተዘጉ ሻማዎች ያስፈልጋሉ።` : `Need ${needed} closed candles. Currently ${closed.length}.`)}</Label>
          <Label muted size={13}>{explanation[name]}</Label>
        </>}
      </View>;
    })}
  </View>;
}
