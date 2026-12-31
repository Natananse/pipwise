import { PuzzleShare } from './PuzzleShare';
import { router } from 'expo-router';
import { PracticeAction } from './PracticeScreen';
import { PracticeChooser } from './PracticeChooser';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, type ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { lightHaptic } from '../lib/haptics';
import { useLearnerRecord } from '../lib/learnerRecords';
import { advance, emptyPractice, startPuzzle, validPractice, type PuzzleAction } from '../lib/practiceLog';
import { feeCode, optionsInOrder, puzzleByCode, signedUSD, type Plot, type Puzzle } from '../lib/puzzles';
import { AppButton, ErrorState, Label, LoadingState, Row } from './design';
import { ReferenceScreen, useReferenceColors } from './reference';

export function PuzzlePlot({ chart, height = 108 }: { chart: Plot; height?: number }) {
  const low = Math.min(...chart.values), span = Math.max(...chart.values) - low || 1;
  const y = (value: number) => 92 - 78 * (value - low) / span;
  const step = 300 / (chart.values.length - 1);
  return <View accessible accessibilityLabel={chart.start + ', ' + chart.end} style={{ gap: 6 }}>
    <Svg width="100%" height={height} viewBox="0 0 320 108" preserveAspectRatio="none" aria-hidden>
      {[14, 40, 66, 92].map(row => <Line key={row} x1={0} x2={320} y1={row} y2={row} stroke="#415C81" strokeDasharray="4 5" />)}
      {chart.range ? <>
        <Line x1={160} x2={160} y1={14} y2={92} stroke="#EAF1FF" strokeWidth={5} />
        {[14,92].map(row => <Line key={row} x1={120} x2={200} y1={row} y2={row} stroke="white" strokeWidth={3} />)}
        <Circle cx={160} cy={53} r={7} fill="white" />
      </> : chart.values.slice(1).map((close, index) => {
        const open = chart.values[index];
        const x = 10 + (index + .5) * step, top = Math.min(y(open), y(close)), height = Math.max(2, Math.abs(y(open) - y(close)));
        const color = close >= open ? '#A9C9FF' : '#FF9487';
        if (chart.hypotheticalAfter !== undefined) {
          return <Line key={index} x1={10 + index * step} y1={y(open)} x2={10 + (index+1) * step} y2={y(close)}
            stroke={color} strokeWidth={4} strokeDasharray={index >= chart.hypotheticalAfter ? '6 5' : undefined} />;
        }
        return <Rect key={index} x={x - step * .26} y={top} width={step * .52} height={height} rx={1.5} fill={color} />;
      })}
    </Svg>
    <Row style={{ flexWrap: 'wrap' }}><Label bold color="#FFFFFF">{chart.start}</Label><Label bold color="#FFFFFF">{chart.end}</Label></Row>
  </View>;
}
function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  // Offscreen entering animations can stay at zero opacity when Android disables motion.
  if (useReducedMotion()) return <View>{children}</View>;
  return <Animated.View entering={FadeInDown.delay(delay).duration(180).reduceMotion(ReduceMotion.System)}>{children}</Animated.View>;
}
export function Explanation({ puzzle, math }: { puzzle: Puzzle; math: boolean }) {
  const c = useReferenceColors();
  const fees = puzzle.calculation;
  return <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
    {fees && <View style={{ padding: 16, gap: 9, borderRadius: 18, backgroundColor: c.charcoal }}>
      {([['Gross move', signedUSD(fees.gross), '#A9C9FF'], ['Both fees', signedUSD(-fees.total, 5), '#FFAAA0'],
        ['Net result', signedUSD(fees.net), fees.net < 0 ? '#FFAAA0' : '#A9C9FF']] as const).map(([label, value, color], i) =>
        <Reveal key={label} delay={i * 135}><Row style={{ flexWrap: 'wrap' }}><Label color="white">{label}</Label><Label bold size={i === 2 ? 23 : 17} color={color}>{value}</Label></Row></Reveal>)}
      {math && <View style={{ gap: 6, paddingTop: 8, borderTopWidth: 1, borderColor: '#415C81' }}>
        <Label color="white">Open · $1,085 × 0.0002 = ${fees.opening.toFixed(5)}</Label>
        <Label color="white">Close · ${(puzzle.chart.values.at(-1)! * 1000).toFixed(2)} × 0.0002 = ${fees.closing.toFixed(5)}</Label>
        <Label bold color="white">{signedUSD(fees.gross)} − ${fees.total.toFixed(5)} = {signedUSD(fees.net, 5)}</Label>
      </View>}
    </View>}
    <Label bold size={16}>{puzzle.explanation}</Label>
  </View>;
}
export function PuzzlePlayer({ onCharts }: { onCharts: () => void }) {
  const c = useReferenceColors();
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
    <View style={{ gap: 6, padding: small ? 12 : 16, borderRadius: 22, backgroundColor: c.charcoal }}>
      {height < 680 && !a.day
        ? <Label color="#EAF1FF" bold size={12}>{puzzle.id} · {puzzle.source} · {puzzle.topic}</Label>
        : <>
          <Label color="#EAF1FF" bold size={12}>{a.day ? 'Daily · ' + a.day : 'Can You Beat the Chart?'} · {puzzle.id}</Label>
          <Label color="#EAF1FF" size={12}>{puzzle.source} · {puzzle.topic}</Label>
        </>}
      <Label color="white" bold size={small ? 14 : 16}>{puzzle.facts}</Label>
      <Reveal><PuzzlePlot chart={puzzle.chart} height={small ? 72 : 100} /></Reveal>
    </View>
    <Label bold size={small ? 20 : 23}>{puzzle.question}</Label>
    <View style={{ gap: small ? 6 : 8 }}>
      {options.map((choice, i) => {
        const selected = a.choice === choice.id, answer = !!chosen && choice.id === puzzle.correct;
        const label = String.fromCharCode(65 + i) + '   ' + choice.label;
        const status = answer ? selected ? '✓ Correct' : '✓ Answer' : selected ? 'Selected' : '';
        return <Pressable key={choice.id} accessibilityRole="button" accessibilityState={{ selected, disabled: !!chosen }}
          accessibilityLabel={[label, status].join(' ')} disabled={!!chosen} onPress={() => { revealFor.current = value.active; lightHaptic(); act('answer', choice.id); }}
          style={({ pressed }) => ({ minHeight: small ? 48 : 52, paddingVertical: 10, paddingHorizontal: 18, borderWidth: 1.5, borderColor: selected && !answer ? c.red : answer || selected ? c.blue : c.line, borderRadius: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, justifyContent: 'space-between', backgroundColor: pressed || answer || selected ? c.selection : c.white })}>
          <Label bold size={17}>{label}</Label>{!!status && <Label bold>{status}</Label>}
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
        <Label bold color={correct ? c.blue : c.red}>Your pick · {chosen.label}. {chosen.feedback}</Label>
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
