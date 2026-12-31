import { ExerciseBackdrop, PuzzlePlayer } from '../../components/PuzzlePlayer';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, Switch, View, useWindowDimensions } from 'react-native';
import { AppButton, Icon, Label, LoadingState, Row } from '../../components/design';
import { PredictionChart } from '../../components/PredictionChart';
import { ReferenceCard, ReferenceScreen, useReferenceColors } from '../../components/reference';
import { chartPracticeRound, practiceRoundCount, Prediction } from '../../lib/chartPractice';
import { useWorkspace } from '../../lib/workspace';
import { fitChartHeight, responsiveLayout } from '../../lib/responsiveLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Analyse() {
  const { loaded } = useWorkspace();
  const { open } = useLocalSearchParams<{ open?: string }>();
  return <>{!loaded ? <LoadingState /> : open === 'charts'
    ? <ChartPractice onBack={() => router.setParams({ open: undefined })} />
    : <PuzzlePlayer onCharts={() => router.setParams({ open: 'charts' })} />}</>;
}
function ChartPractice({ onBack }: { onBack: () => void }) {
  const c = useReferenceColors();
  const { practiceSet = 0, predictionAnswers, answerPrediction, update, language } = useWorkspace();
  const am = language === 'am';
  const allRounds = useMemo(() => Array.from({ length: practiceRoundCount }, (_, index) => chartPracticeRound(index, practiceSet)), [practiceSet]);
  const firstUnanswered = allRounds.findIndex(item => !predictionAnswers[item.id]);
  const [current, setCurrent] = useState(() => Math.max(0, firstUnanswered));
  const [indicators, setIndicators] = useState(false);
  const [fullHistory, setFullHistory] = useState(false);
  const { width, height } = useWindowDimensions();
  const layout = responsiveLayout({ width, height, insets: useSafeAreaInsets() });
  const round = allRounds[current];
  const answer = predictionAnswers[round.id];
  const answered = !!answer;
  const completed = allRounds.filter(item => predictionAnswers[item.id]);
  const scored = completed.filter(item => item.result !== 'flat');
  const score = completed.filter(item => predictionAnswers[item.id] === item.result).length;
  const choose = (direction: Prediction) => { if (!answered) answerPrediction(round.id, direction); };
  const next = () => {
    if (firstUnanswered >= 0) {
      const following = allRounds.findIndex((item, index) => index > current && !predictionAnswers[item.id]);
      setCurrent(following < 0 ? firstUnanswered : following);
      return;
    }
    const remaining = { ...predictionAnswers };
    for (const item of allRounds) delete remaining[item.id];
    update({ predictionAnswers: remaining, practiceSet: (practiceSet + 1) % 56 });
    setCurrent(0);
  };
  const chartBack = am ? 'ወደ ጥያቄዎች ይመለሱ' : 'Back to puzzles';
  const entry = round.entry.toFixed(round.asset.precision);
  const exit = round.exit.toFixed(round.asset.precision);
  const result = am
    ? round.result === 'flat' ? 'አልተለወጠም · ነጥብ የለውም' : answer === round.result ? 'ትክክል' : 'ስህተት'
    : round.result === 'flat' ? 'Flat · unscored' : answer === round.result ? 'Correct' : 'Incorrect';
  const change = Math.abs((round.exit / round.entry - 1) * 100).toFixed(2);
  const splitView = layout.landscape && layout.usableWidth >= 560 && layout.usableHeight < 600;
  const controls = answered
    ? <AppButton label={firstUnanswered < 0 ? (am ? 'እንደገና ይለማመዱ' : 'Practice again') : (am ? 'ቀጣይ ገበታ' : 'Next chart')} onPress={next} />
    : <Row style={{ gap: 14 }}><PredictionButton label={am ? '↓ ዝቅ' : '↓ Down'} color="#B63842" onPress={() => choose('down')} /><PredictionButton label={am ? '↑ ከፍ' : '↑ Up'} color="#006B50" onPress={() => choose('up')} /></Row>;
  const prompt = <>
    <View style={{ gap: 5 }}>
      <Row style={{ flexWrap: 'wrap', gap: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={chartBack} onPress={onBack}
          style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? .7 : 1 })}>
          <Icon name="arrow-back" color={c.green} size={19} />
          <Label bold color={c.green}>{chartBack}</Label>
        </Pressable>
        <Label muted size={13}>{completed.length}/{practiceRoundCount} {am ? 'ተመልሷል' : 'answered'}</Label>
      </Row>
      <View accessibilityRole="progressbar" accessibilityLabel={am ? 'የገበታ ልምምድ' : 'Chart practice'}
        accessibilityValue={{ min: 0, max: practiceRoundCount, now: completed.length }} style={{ flexDirection: 'row', gap: 4 }}>
        {allRounds.map(item => <View key={item.id} style={{ flex: 1, height: 6, borderRadius: 3,
          backgroundColor: predictionAnswers[item.id] ? c.green : c.line }} />)}
      </View>
    </View>
    <Label bold size={layout.compactHeight ? 15 : 18} color={c.ink}>{answered
      ? `${result} · ${entry} → ${exit}`
      : am ? `አምስተኛው አዲስ ሻማ ከ${entry} በላይ ወይስ በታች ይዘጋል?` : `Will the fifth new candle close above or below ${entry}?`}</Label>
  </>;
  const chart = (
    <View style={{ marginHorizontal: splitView ? 0 : -10, borderRadius: 22, overflow: 'hidden', backgroundColor: '#07241E' }}>
      <ExerciseBackdrop />
      <Row style={{ paddingHorizontal: 14, paddingTop: 8, flexWrap: 'wrap', gap: 6 }}>
        <View style={{ gap: 2 }}>
          <Label size={15} bold color="white">{round.asset.symbol} · {round.frame.replace('h', 'H')}</Label>
          <Label size={11} color="#C6E4D8">{am ? 'ልምምድ · ገበታ' : 'Simulated · Chart'} {current + 1}</Label>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={fullHistory
          ? (am ? 'የቅርብ ጊዜ ሻማዎችን አሳይ' : 'Show recent candles')
          : (am ? 'ሁሉንም ሻማዎች አሳይ' : 'Show all candles')}
          onPress={() => setFullHistory(value => !value)}
          style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}>
          <Row style={{ gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20,
            borderWidth: 1, borderColor: '#D5FFEA55', backgroundColor: '#DDFFEE1C' }}>
            <Icon name={fullHistory ? 'add-circle-outline' : 'remove-circle-outline'} size={16} color="#DEFFF0" />
            <Label size={12} bold color="#DEFFF0">{fullHistory ? (am ? 'አጉላ' : 'Zoom in') : (am ? 'ሁሉንም አሳይ' : 'Show all')}</Label>
          </Row>
        </Pressable>
      </Row>
      <PredictionChart candles={answered ? [...round.visible, ...round.future] : round.visible}
        precision={round.asset.precision} indicators={indicators} revealed={answered} split={round.visible.length}
        fullHistory={fullHistory} am={am} height={splitView ? fitChartHeight(Math.max(120, layout.usableHeight - 154), 310, 140) : layout.compactHeight
          ? fitChartHeight(Math.max(100, layout.usableHeight - 132), 260, 140)
          : Math.max(200, Math.min(300, width * 0.68, layout.usableHeight - 500))} />
    </View>
  );
  const movingAverage = (
    <Row style={{ minHeight: 44 }}>
      <Label size={13} color={c.ink} style={{ flex: 1 }}>{am ? 'የ7 ሻማዎች ተንቀሳቃሽ አማካይ' : '7-period simple moving average'}{indicators && (am ? ' · ቢጫ መስመር' : ' · yellow line')}</Label>
      <Switch accessibilityLabel={am ? 'የ7 ሻማዎችን አማካይ አሳይ' : 'Show 7-period simple moving average'} value={indicators} onValueChange={setIndicators} trackColor={{ false: '#89938C', true: '#0A8965' }} thumbColor="white" />
    </Row>
  );
  return <ReferenceScreen key={round.id} header={splitView ? null : undefined} reserveDock={splitView}
    contentStyle={{ paddingHorizontal: splitView ? 10 : 16, paddingTop: layout.compactHeight ? 8 : 14, gap: layout.compactHeight ? 12 : 18 }}
    footer={splitView ? undefined : controls}>
    {splitView ? <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingBottom: 16 }}>
      <View style={{ flex: 1.6 }}>{chart}</View>
      <View style={{ flex: 1, minWidth: 208, gap: 10 }}>{prompt}{controls}{movingAverage}</View>
    </View> : <>{prompt}{chart}{movingAverage}</>}
    {answered ? <ReferenceCard style={{ backgroundColor: c.white, borderColor: round.result === 'flat' ? c.line : answer === round.result ? c.green : c.red, padding: 16 }}>
      <Row><Icon name={answer === round.result ? 'checkmark-circle' : 'bulb-outline'} color={round.result === 'flat' ? c.muted : answer === round.result ? c.green : c.red} size={24} /><Label bold size={16} style={{ flex: 1 }} color={c.ink}>{am ? 'ከአምስት ሻማዎች በኋላ' : 'After five candles'}</Label></Row>
      <Label size={13} color={c.ink}>{am
        ? `«${answer === 'up' ? 'ከፍ' : 'ዝቅ'}» መረጡ። ከተቆራረጠው መስመር በኋላ ያለው አምስተኛ ሻማ በ${exit} ተዘጋ። ከቀድሞው ዋጋ ${round.result === 'flat' ? 'አልተለወጠም' : change + (round.result === 'up' ? '% ከፍ ብሏል' : '% ዝቅ ብሏል')}።`
        : `You chose ${answer.toUpperCase()}. The fifth candle after the dashed line closed at ${exit}, ${round.result.toUpperCase()} ${change}% from the last visible close.`}</Label>
      <Label size={12} muted>{am ? 'ተመሳሳይ ቅርጽ የተለየ ውጤት ሊኖረው ይችላል። በእነዚህ የልምምድ ዋጋዎች የእውነተኛ ገበያን ሁኔታ መተንበይ አይቻልም።' : 'A similar pattern can lead to a different outcome. These generated prices cannot predict a live market.'}</Label>
    </ReferenceCard> : <Label muted size={13}>{am ? 'የመጨረሻውን የሚታይ ሻማ መዝጊያ ዋጋ ከአምስተኛው አዲስ ሻማ መዝጊያ ዋጋ ጋር ያወዳድሩ። ይህ ልምምድ ሂሳብዎን አይቀይርም።' : 'Compare the last visible close with the fifth new close. This simulated exercise has no effect on your wallet.'}</Label>}
    <Row style={{ flexWrap: 'wrap' }}><Label muted size={13}>{completed.length ? (am ? `ከ${scored.length} ውስጥ ${score} ትክክል` : `${score} of ${scored.length} correct`) : (am ? 'ለመጀመር አቅጣጫ ይምረጡ' : 'Choose a direction to begin')}</Label><Pressable accessibilityRole="button" onPress={() => router.push('/portfolio')} style={{ minHeight: 48, justifyContent: 'center' }}><Label size={12} bold color={c.green}>{am ? 'የፖርትፎሊዮ ትንታኔ' : 'Portfolio analytics'} →</Label></Pressable></Row>
    <Row style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 6 }}>{allRounds.map((item, index) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={am ? `ገበታ ${index + 1}፣ ${predictionAnswers[item.id] ? 'ተመልሷል' : 'አልተመለሰም'}` : `Chart ${index + 1}, ${predictionAnswers[item.id] ? 'answered' : 'unanswered'}`} accessibilityState={{ selected: index === current }} onPress={() => setCurrent(index)} style={({ pressed }) => ({ minWidth: 48, minHeight: 48, borderRadius: 16, backgroundColor: index === current ? '#006B50' : predictionAnswers[item.id] ? c.selection : c.white, justifyContent: 'center', alignItems: 'center', opacity: pressed ? 0.6 : 1 })}><Label size={13} bold color={index === current ? 'white' : c.ink}>{index + 1}</Label></Pressable>)}</Row>
    <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የገበያ ገበታ ጥናቶችን ይክፈቱ' : 'Open Market desk chart studies'} onPress={() => router.push('/market-tools')} style={({ pressed }) => ({ padding: 16, minHeight: 64, gap: 5, backgroundColor: c.white, borderRadius: 16, borderColor: c.line, borderWidth: 1, opacity: pressed ? 0.65 : 1 })}><Label bold size={14} color={c.ink}>{am ? 'የገበያ ገበታ ጥናቶች' : 'Market desk chart studies'} →</Label><Label size={12} color={c.muted}>{am ? 'EMA፣ RSI፣ MACD፣ ATR እና ዋጋ ከነበረበት ወሰን ሲወጣ ሊፈጠሩ የሚችሉ ሁኔታዎችን ይመልከቱ።' : 'Explore EMA, RSI, MACD, ATR and breakout scenarios in Market desk.'}</Label></Pressable>
  </ReferenceScreen>;
}
function PredictionButton({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, minHeight: 58, backgroundColor: color, borderRadius: 16, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}><Label bold size={18} color="white">{label}</Label></Pressable>;
}
