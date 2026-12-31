import { PuzzleShare } from './PuzzleShare';
import { router } from 'expo-router';
import { PracticeAction } from './PracticeScreen';
import { PracticeChooser } from './PracticeChooser';
import React, { useEffect, useId, useRef, useState } from 'react';
import { Pressable, type ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { lightHaptic } from '../lib/haptics';
import { useLearnerRecord } from '../lib/learnerRecords';
import { advance, emptyPractice, startPuzzle, validPractice, type PuzzleAction } from '../lib/practiceLog';
import { feeCode, optionsInOrder, puzzleByCode, puzzleCandles, signedUSD, type Plot, type Puzzle } from '../lib/puzzles';
import { candleSlots, ExerciseCandle } from './ExerciseCandle';
import { AppButton, ErrorState, Label, LoadingState, Row } from './design';
import { ReferenceScreen, referenceColors as c, useReferenceColors } from './reference';

/** The bright part stays in the heading, away from the candles and their guides. */
export function ExerciseBackdrop() {
  const id = 'exercise' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
    <Svg width="100%" height="100%" viewBox="0 0 360 240" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id} x1="0%" y1="0%" x2="25%" y2="88%">
          <Stop offset="0" stopColor="#075440" />
          <Stop offset=".52" stopColor="#042E25" />
          <Stop offset="1" stopColor="#07241E" />
        </LinearGradient>
      </Defs>
      <Path d="M0 0H360V240H0Z" fill={`url(#${id})`} />
      <Path d="M144 0Q265 77 360 14V0Z" fill="#72E8B5" opacity=".05" />
      <Path d="M192 0Q279 50 360 12" stroke="#B9F9DB" strokeOpacity=".11" fill="none" />
    </Svg>
  </View>;
}

export function PuzzlePlot({ chart, height = 108 }: { chart: Plot; height?: number }) {
  const bars = puzzleCandles(chart);
  if (bars.length) {
    return <PuzzleCandles bars={bars} start={chart.start} end={chart.end} height={height} />;
  }
  // Account balances, price snapshots and unknown intrabar order retain their original plots.
  const low = Math.min(...chart.values), span = Math.max(...chart.values) - low;
  const y = (value: number) => span ? 92 - 78 * (value - low) / span : 53;
  const step = 300 / Math.max(1, chart.values.length - 1);
  return <View accessible accessibilityLabel={chart.start + ', ' + chart.end} style={{ gap: 6 }}>
    <Svg width="100%" height={height} viewBox="0 0 320 108" preserveAspectRatio="none" aria-hidden>
      {[14, 40, 66, 92].map(row => <Line key={row} x1={0} x2={320} y1={row} y2={row} stroke="#465249" strokeDasharray="4 5" />)}
      {chart.range ? <>
        <Line x1={160} x2={160} y1={14} y2={92} stroke="#BFEBD9" strokeWidth={5} />
        {[14,92].map(row => <Line key={row} x1={120} x2={200} y1={row} y2={row} stroke="white" strokeWidth={3} />)}
        <Circle cx={160} cy={53} r={7} fill="white" />
      </> : chart.values.slice(1).map((value, index) => {
        const previous = chart.values[index];
        const hypothetical = chart.hypotheticalAfter !== undefined && index >= chart.hypotheticalAfter;
        return <Line key={index} x1={10 + index * step} y1={y(previous)} x2={10 + (index + 1) * step} y2={y(value)}
          stroke={value >= previous ? '#72E8B5' : '#FF9487'} strokeWidth={2.5} strokeLinecap="round"
          strokeDasharray={hypothetical ? '6 5' : undefined} />;
      })}
    </Svg>
    <Row style={{ flexWrap: 'wrap' }}><Label bold color="#FFFFFF">{chart.start}</Label><Label bold color="#FFFFFF">{chart.end}</Label></Row>
  </View>;
}

function PuzzleCandles({ bars, start, end, height }: {
  bars: ReturnType<typeof puzzleCandles>; start: string; end: string; height: number;
}) {
  const low = Math.min(...bars.map(bar => bar.low));
  const high = Math.max(...bars.map(bar => bar.high));
  const y = (value: number) => high === low ? height / 2 : height * (0.84 - 0.68 * (value - low) / (high - low));
  // Keep the candles at their native size. Longer screens extend only the price guides.
  const width = bars.length * 16 + 16;
  const slots = candleSlots(8, width - 8, bars.length, bars.length);
  const first = bars[0], last = bars[bars.length - 1];
  const guide = '#7BB8A1';
  const caption = (label: string, price: number, right: boolean) => {
    const [name, value] = label.split(' ');
    const above = y(price) > height / 2;
    const textAlign = right ? 'right' : 'left';
    return <View style={{ flex: 1, minHeight: height, justifyContent: above ? 'flex-end' : 'flex-start',
      paddingBottom: above ? height - y(price) : 0, paddingTop: above ? 0 : y(price) }}>
      {!above && <View style={{ height: 1, backgroundColor: guide }} />}
      <Label size={11} color="#B8E7D2" style={{ textAlign }}>{name}</Label>
      <Label size={14} bold color="white" style={{ textAlign }}>{value}</Label>
      {above && <View style={{ height: 1, backgroundColor: guide }} />}
    </View>;
  };
  return <View accessible accessibilityRole="image" accessibilityLabel={`${start}, ${end}. ${bars.length} simulated ${bars.length === 1 ? 'candle' : 'candles'}.`}
    style={{ flexDirection: 'row', alignItems: 'center' }}>
    {caption(start, first.open, false)}
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <Line x1={0} x2={slots.x(0)} y1={y(first.open)} y2={y(first.open)} stroke={guide} />
      <Line x1={slots.x(bars.length - 1)} x2={width} y1={y(last.close)} y2={y(last.close)} stroke={guide} />
      {bars.map((bar, index) => <ExerciseCandle key={index} index={index} slots={slots} y={y}
        {...bar} color={bar.close >= bar.open ? '#62E1A9' : '#FF918D'} />)}
    </Svg>
    {caption(end, last.close, true)}
  </View>;
}
function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  // Offscreen entering animations can stay at zero opacity when Android disables motion.
  if (useReducedMotion()) return <View>{children}</View>;
  return <Animated.View entering={FadeInDown.delay(delay).duration(180).reduceMotion(ReduceMotion.System)}>{children}</Animated.View>;
}
export function Explanation({ puzzle, math }: { puzzle: Puzzle; math: boolean }) {
  const fees = puzzle.calculation;
  return <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
    {fees && <View style={{ padding: 16, gap: 9, borderRadius: 18, backgroundColor: '#07241E' }}>
      {([['Gross move', signedUSD(fees.gross), '#72E8B5'], ['Both fees', signedUSD(-fees.total, 5), '#FFAAA0'],
        ['Net result', signedUSD(fees.net), fees.net < 0 ? '#FFAAA0' : '#72E8B5']] as const).map(([label, value, color], i) =>
        <Reveal key={label} delay={i * 135}><Row style={{ flexWrap: 'wrap' }}><Label color="white">{label}</Label><Label bold size={i === 2 ? 23 : 17} color={color}>{value}</Label></Row></Reveal>)}
      {math && <View style={{ gap: 6, paddingTop: 8, borderTopWidth: 1, borderColor: '#657069' }}>
        <Label color="white">Open · $1,085 × 0.0002 = ${fees.opening.toFixed(5)}</Label>
        <Label color="white">Close · ${(puzzle.chart.values.at(-1)! * 1000).toFixed(2)} × 0.0002 = ${fees.closing.toFixed(5)}</Label>
        <Label bold color="white">{signedUSD(fees.gross)} − ${fees.total.toFixed(5)} = {signedUSD(fees.net, 5)}</Label>
      </View>}
    </View>}
    <Label bold size={16}>{puzzle.explanation}</Label>
  </View>;
}
export function PuzzlePlayer({ onCharts }: { onCharts: () => void }) {
  const palette = useReferenceColors();
  const dark = palette.ink !== c.ink;
  const { value, ready, update, error, retry } = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const [sharing, setSharing] = useState(false);
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const revealFor = useRef<string | null>(null);
  const { height } = useWindowDimensions();
  const small = height < 780;
  const a = value.attempts[value.active];
  const puzzle = puzzleByCode(a?.id ?? feeCode)!;
  useEffect(() => {
    if (!ready) return;
    if (!a) update(log => startPuzzle(log, puzzle));
    else if (a.choice && !a.explained) update(log => advance(log, value.active, 'explain'));
  }, [a, ready, puzzle, update, value.active]);
  const problem = error ? <View><ErrorState message={error} /><AppButton label="Retry" onPress={retry} /></View> : null;
  if (!a || !ready) return <ReferenceScreen>{problem || <LoadingState />}</ReferenceScreen>;
  const act = (action: PuzzleAction, id?: string) => update(log => advance(log, value.active, action, id));
  const options = optionsInOrder(puzzle, a.order);
  const chosen = options.find(choice => choice.id === a.choice);
  const correct = a.choice === puzzle.correct;
  return <ReferenceScreen key={value.active + '-' + a.tries} scrollRef={scroll} reserveDock header={small ? null : undefined}
    contentStyle={{ maxWidth: 640, paddingTop: 8, paddingHorizontal: 14, gap: small ? 8 : 12 }}>
    {problem}
    <PracticeChooser log={value} update={update} onCharts={onCharts} />
    <View style={{ gap: 6, padding: small ? 12 : 16, borderRadius: 22, overflow: 'hidden', backgroundColor: '#07241E' }}>
      <ExerciseBackdrop />
      {height < 680 && !a.day
        ? <Label color="#B8E7D2" bold size={12}>{puzzle.id} · {puzzle.source} · {puzzle.topic}</Label>
        : <>
          <Row style={{ flexWrap: 'wrap', gap: 4 }}>
            <Label color="white" bold size={14}>{a.day ? 'Daily · ' + a.day : 'Can You Beat the Chart?'}</Label>
            <View style={{ borderRadius: 12, backgroundColor: '#DDFFEE1C', paddingHorizontal: 9, paddingVertical: 3 }}>
              <Label color="#CDFFE6" bold size={11}>{puzzle.id}</Label>
            </View>
          </Row>
          <Label color="#B8E7D2" size={12}>{puzzle.source} · {puzzle.topic}</Label>
        </>}
      <Label color="white" bold size={small ? 14 : 16}>{puzzle.facts}</Label>
      <Reveal><PuzzlePlot chart={puzzle.chart} height={small ? 72 : 100} /></Reveal>
    </View>
    <Label bold size={small ? 20 : 23}>{puzzle.question}</Label>
    <View style={{ gap: small ? 6 : 8 }}>
      {options.map((choice, i) => {
        const selected = a.choice === choice.id, answer = !!chosen && choice.id === puzzle.correct;
        const letter = String.fromCharCode(65 + i);
        const label = letter + '   ' + choice.label;
        const status = answer ? selected ? '✓ Correct' : '✓ Answer' : selected ? 'Selected' : '';
        const accent = answer ? '#006B50' : selected ? '#AB343D' : dark ? '#72E8B5' : '#006B50';
        const tint = selected && !answer ? (dark ? '#40262A' : '#FDEBE8') : dark ? '#15392D' : '#E2F5EB';
        return <Pressable key={choice.id} accessibilityRole="button" accessibilityState={{ selected, disabled: !!chosen }}
          accessibilityLabel={[label, status].join(' ')} disabled={!!chosen} onPress={() => { revealFor.current = value.active; lightHaptic(); act('answer', choice.id); }}
          style={({ pressed }) => ({ minHeight: small ? 48 : 54, paddingVertical: 8, paddingHorizontal: 12,
            borderWidth: 1, borderColor: selected || answer || pressed ? accent : palette.line, borderRadius: 16,
            flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10,
            backgroundColor: pressed || selected || answer ? tint : palette.white })}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: selected || answer ? accent : tint,
            alignItems: 'center', justifyContent: 'center' }}>
            <Label bold size={14} color={selected || answer ? 'white' : accent}>{letter}</Label>
          </View>
          <Label bold size={16} style={{ flexGrow: 1, flexShrink: 1 }}>{choice.label}</Label>
          {!!status && <Label bold size={13} color={answer ? palette.green : palette.red}>{status}</Label>}
        </Pressable>;
      })}
    </View>
    {chosen ? <>
      <View accessibilityLiveRegion="polite" onLayout={({ nativeEvent }) => {
        // Scroll only for a new answer, never on restore, rotation or a font change.
        if (revealFor.current !== value.active) return;
        revealFor.current = null;
        // Android may still clamp scrollTo to the shorter, unanswered layout in this frame.
        const viewport = scroll.current;
        const y = Math.max(0, nativeEvent.layout.y - 8);
        requestAnimationFrame(() => {
          if (viewport && viewport === scroll.current) viewport.scrollTo({ y, animated: false });
        });
      }}>
        <Label bold color={dark ? (correct ? palette.green : palette.red) : (correct ? '#10633D' : '#884026')}>Your pick · {chosen.label}. {chosen.feedback}</Label>
      </View>
      <Explanation puzzle={puzzle} math={a.math} />
      {!!puzzle.calculation && <AppButton compact variant="secondary" label={a.math ? 'Hide the math' : 'Show the math'} onPress={() => act('math')} />}
      {!puzzle.calculation && <PracticeAction label={`Practice lesson ${puzzle.lesson}`} onPress={() => router.push({ pathname: '/mini-lesson', params: { number: String(puzzle.lesson) } })} />}
      {!!puzzle.calculation && <PracticeAction label={puzzle.id === feeCode ? 'Try another' : 'Review the two-pip example'} onPress={() => act('another')} />}
      <AppButton label="Challenge a friend" variant="secondary" icon="share-outline" onPress={() => setSharing(true)} />
      <AppButton label={puzzle.id === feeCode ? 'Review this question again' : 'Retry this puzzle'} variant="ghost" onPress={() => act('retry')} />
    </> : <Label muted size={13}>Choose one answer. Practice here never changes your virtual wallet.</Label>}
    <AppButton label="Present this puzzle" variant="ghost" onPress={() => router.push({ pathname: '/presentation', params: { code: puzzle.id } })} />
    {sharing && <PuzzleShare code={puzzle.id} onClose={() => setSharing(false)} onOpen={() => act('shared')} />}
  </ReferenceScreen>;
}
