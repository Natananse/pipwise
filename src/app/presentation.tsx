import React, { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton, Label, Row, ScreenSystemBars } from '../components/design';
import { Explanation, PuzzlePlot } from '../components/PuzzlePlayer';
import { useLearnerRecord } from '../lib/learnerRecords';
import { emptyPractice, validPractice } from '../lib/practiceLog';
import { presentationFrame } from '../lib/presentation';
import { feeCode } from '../lib/puzzles';
import { ThemeSurface } from '../lib/theme';

export default function Presentation() {
  const { code } = useLocalSearchParams<{code?: string}>();
  const { value } = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const [elapsed, setElapsed] = useState(0);
  const [start, setStart] = useState<number | null>(null);
  const active = useIsFocused();
  const { height } = useWindowDimensions();
  const frame = presentationFrame(typeof code === 'string' ? code : feeCode, elapsed, value);
  const { puzzle, reveal, second, answer, options, end } = frame;
  const compact = height < 750;
  useEffect(() => {
    if (!active || start === null) return;
    // One schedule from a single origin avoids drift between the three scenes.
    const timers = [8000,14000,20000].filter(t => t <= end).map(t => setTimeout(() => {
      setElapsed(t);
      if (t === end) setStart(null);
    }, Math.max(0,start+t-Date.now())));
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') setStart(null); });
    return () => { timers.forEach(clearTimeout); listener.remove(); };
  }, [active,start,end]);
  const leave = () => router.canGoBack() ? router.back() : router.replace('/analyse');
  const next = () => setElapsed(!reveal && !second ? 8000 : reveal && puzzle.id === feeCode ? 14000 : 0);
  return <ThemeSurface tone="dark"><SafeAreaView style={{ flex: 1, backgroundColor: '#17211D' }}>
    <ScreenSystemBars style="light" backgroundColor="#17211D" />
    <ScrollView key={puzzle.id+String(reveal)} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 680, alignSelf: 'center', padding: compact ? 15 : 22, gap: compact ? 8 : 14 }}>
      <Row style={{ flexWrap: 'wrap' }}><Label bold size={17} color="#C8F169">PipWise</Label><Label size={13} color="#C9DBCF">Simulated exercise · {puzzle.id}</Label></Row>
      <Label bold size={compact ? 22 : 28} color="white">{puzzle.question}</Label>
      <Label color="#DEECE5" size={compact ? 14 : 16}>{puzzle.facts}</Label>
      {!reveal && <PuzzlePlot chart={puzzle.chart} />}
      {answer ? <>
        <Label bold color="#86F7C5" size={22}>{answer.letter} · {answer.label}</Label>
        {frame.selected && <Label color="#DEECE5">Your pick · {options.find(c => c.id === frame.selected)?.label}</Label>}
        <Explanation puzzle={puzzle} math={false} />
      </> : <>
        {options.map(c => <View key={c.letter} style={{ paddingVertical: compact ? 9 : 13, paddingHorizontal: 18, borderRadius: 16, backgroundColor: '#F4F6F1' }}>
          <Label bold size={compact ? 16 : 19} color="#15221A">{c.letter}   {c.label}</Label>
        </View>)}
        <Label bold color="#C8F169" size={compact ? 16 : 19}>{frame.question}</Label>
      </>}
    </ScrollView>
    {start !== null ? <Pressable accessibilityRole="button" onPress={() => setStart(null)} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Label color="#BCD2C2">Stop demo</Label></Pressable> :
      <Row style={{ justifyContent: 'center', flexWrap: 'wrap', paddingHorizontal: 6, paddingBottom: 8 }}>
        <AppButton label="Exit" variant="ghost" compact onPress={leave} />
        <AppButton label={`Play ${end/1000}s`} variant="secondary" compact onPress={() => { setElapsed(0); setStart(Date.now()); }} />
        <AppButton label={second ? 'Restart' : reveal ? puzzle.id === feeCode ? 'Next' : 'Restart' : 'Reveal'} compact onPress={next} />
      </Row>}
  </SafeAreaView></ThemeSurface>;
}
