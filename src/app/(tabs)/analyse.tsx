import { PuzzlePlayer } from '../../components/PuzzlePlayer';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, Switch, View, useWindowDimensions } from 'react-native';
import { AppButton, Icon, Label, LoadingState, Row } from '../../components/design';
import { PredictionChart } from '../../components/PredictionChart';
import { ReferenceCard, ReferenceScreen, referenceColors as c } from '../../components/reference';
import { chartPracticeRound, practiceRoundCount, Prediction } from '../../lib/chartPractice';
import { ThemeSurface } from '../../lib/theme';
import { useWorkspace } from '../../lib/workspace';
import { fitChartHeight, responsiveLayout } from '../../lib/responsiveLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Analyse() {
  const { loaded } = useWorkspace();
  const { open } = useLocalSearchParams<{ open?: string }>();
  const [charts, setCharts] = useState(false);
  return <ThemeSurface tone="light">{loaded ? charts && !open ? <ChartPractice onBack={() => setCharts(false)} /> : <PuzzlePlayer onCharts={() => { if (open) router.setParams({ open: undefined }); setCharts(true); }} /> : <LoadingState />}</ThemeSurface>;
}
function ChartPractice({ onBack }: { onBack: () => void }) {
  const { practiceSet = 0, predictionAnswers, answerPrediction, update } = useWorkspace();
  const allRounds = useMemo(() => Array.from({ length: practiceRoundCount }, (_, index) => chartPracticeRound(index, practiceSet)), [practiceSet]);
  const firstUnanswered = allRounds.findIndex(item => !predictionAnswers[item.id]);
  const [current, setCurrent] = useState(() => Math.max(0, firstUnanswered));
  const [indicators, setIndicators] = useState(false);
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
  return <ReferenceScreen key={round.id} contentStyle={{ paddingHorizontal: 16, paddingTop: layout.compactHeight ? 8 : 14, gap: layout.compactHeight ? 12 : 18 }} footer={answered ? <AppButton label={firstUnanswered < 0 ? 'Practice again' : 'Next chart'} onPress={next} /> : <Row style={{ gap: 14 }}><PredictionButton label="↓ Down" color="#B63842" onPress={() => choose('down')} /><PredictionButton label="↑ Up" color="#136D47" onPress={() => choose('up')} /></Row>}>
    <Pressable accessibilityRole="button" onPress={onBack} style={{ minHeight: 48, justifyContent: 'center' }}><Label bold>← Back to puzzles</Label></Pressable>
    <Row style={{ gap: 16 }}><View accessibilityRole="progressbar" accessibilityLabel="Chart practice" accessibilityValue={{ min: 0, max: practiceRoundCount, now: completed.length }} style={{ flex: 1, height: 12, borderRadius: 8, backgroundColor: '#EFF1F4', overflow: 'hidden' }}><View style={{ height: 12, width: `${completed.length / practiceRoundCount * 100}%`, backgroundColor: '#2FCA64', borderRadius: 8 }} /></View><Label muted size={13}>{completed.length}/{practiceRoundCount} answered</Label></Row>
    <Label bold size={layout.compactHeight ? 15 : 18} color={c.ink}>{answered
      ? `${round.result === 'flat' ? 'Flat · unscored' : answer === round.result ? 'Correct' : 'Incorrect'} · ${round.entry.toFixed(round.asset.precision)} → ${round.exit.toFixed(round.asset.precision)}`
      : `Will the fifth new candle close above or below ${round.entry.toFixed(round.asset.precision)}?`}</Label>
    <View style={{ marginHorizontal: -10, borderRadius: 22, overflow: 'hidden', backgroundColor: '#315657' }}>
      <Row style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 0, justifyContent: 'flex-start', flexWrap: 'wrap' }}><Label size={14} bold color="white">{round.asset.symbol}</Label><View style={{ paddingHorizontal: 8, paddingVertical: 2, backgroundColor: '#F6F7FA', borderRadius: 6 }}><Label bold size={11} color={c.ink}>{round.frame.replace('h', 'H')}</Label></View><Label size={11} color="#E3F2F0">SIMULATED · CHART {current + 1}</Label></Row>
      <PredictionChart candles={answered ? [...round.visible, ...round.future] : round.visible} precision={round.asset.precision} indicators={indicators} revealed={answered} split={round.visible.length} height={layout.compactHeight ? fitChartHeight(Math.max(100, layout.usableHeight - 132), 290, 140) : width > 1050 ? 390 : Math.max(290, Math.min(400, height - 430))} />
    </View>
    <Row><Label size={13} color={c.ink} style={{ flex: 1 }}>7-period simple moving average{indicators ? ' · yellow line' : ''}</Label><Switch accessibilityLabel="Show 7-period simple moving average" value={indicators} onValueChange={setIndicators} trackColor={{ false: '#89938C', true: c.green }} thumbColor="white" /></Row>
    {answered ? <ReferenceCard style={{ backgroundColor: answer === round.result ? '#EDF9F1' : '#FFF3F2', borderColor: answer === round.result ? '#C8EBD5' : '#F6D8D6', padding: 16 }}>
      <Row><Icon name={answer === round.result ? 'checkmark-circle' : 'bulb-outline'} color={answer === round.result ? c.green : c.red} size={24} /><Label bold size={16} style={{ flex: 1 }} color={c.ink}>After five candles</Label></Row>
      <Label size={13} color={c.ink}>You chose {answer.toUpperCase()}. The fifth candle after the dashed line closed at {round.exit.toFixed(round.asset.precision)}, {round.result.toUpperCase()} {Math.abs((round.exit / round.entry - 1) * 100).toFixed(2)}% from the last visible close.</Label>
      <Label size={12} muted>A similar pattern can lead to a different outcome. These generated prices cannot predict a live market.</Label>
    </ReferenceCard> : <Label muted size={13}>Compare the last visible close with the fifth new close. This simulated exercise has no effect on your wallet.</Label>}
    <Row style={{ flexWrap: 'wrap' }}><Label muted size={13}>{completed.length ? `${score} of ${scored.length} correct` : 'Choose a direction to begin'}</Label><Pressable accessibilityRole="button" onPress={() => router.push('/portfolio')} style={{ minHeight: 44, justifyContent: 'center' }}><Label size={12} bold color={c.blue}>Portfolio analytics →</Label></Pressable></Row>
    <Row style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 6 }}>{allRounds.map((item, index) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Chart ${index + 1}, ${predictionAnswers[item.id] ? 'answered' : 'unanswered'}`} accessibilityState={{ selected: index === current }} onPress={() => setCurrent(index)} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 8, backgroundColor: index === current ? c.blue : predictionAnswers[item.id] ? '#E5F7EB' : '#FFFFFF', justifyContent: 'center', alignItems: 'center', opacity: pressed ? 0.6 : 1 })}><Label size={13} bold color={index === current ? 'white' : c.ink}>{index + 1}</Label></Pressable>)}</Row>
    <Pressable accessibilityRole="button" accessibilityLabel="Open Market desk technical outlooks and news" onPress={() => router.push('/market-tools')} style={({ pressed }) => ({ padding: 16, minHeight: 64, gap: 5, backgroundColor: '#E5EEE3', borderRadius: 16, opacity: pressed ? 0.65 : 1 })}><Label bold size={14} color={c.ink}>Market outlooks &amp; news →</Label><Label size={12} color={c.muted}>Explore EMA, RSI, MACD, ATR and breakout scenarios in Market desk.</Label></Pressable>
  </ReferenceScreen>;
}
function PredictionButton({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, minHeight: 58, backgroundColor: color, borderRadius: 16, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}><Label bold size={18} color="white">{label}</Label></Pressable>;
}
