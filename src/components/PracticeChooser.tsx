import React, { useState } from 'react';
import { usePracticeDay } from '../lib/usePracticeDay';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { beginDaily, dailyStatus, nextDay, startPuzzle, type PracticeLog } from '../lib/practiceLog';
import { puzzleByCode, puzzles } from '../lib/puzzles';
import { AppButton, AppInput, Label, Row, Sheet } from './design';
import { useReferenceColors } from './reference';

export function PracticeChooser({ log, update, onCharts }: {
  log: PracticeLog; update: (change: (old: PracticeLog) => PracticeLog) => void; onCharts: () => void;
}) {
  const now = usePracticeDay();
  const colors = useReferenceColors();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 375 || fontScale > 1.08;
  const [show, setShow] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState(false);
  const { unfinished, today } = dailyStatus(log, now);
  const daily = () => { update(old => beginDaily(old, new Date())); setShow(false); };
  const choose = (code: string) => {
    const p = puzzleByCode(code);
    if (!p) { setError(true); return; }
    setShow(false); setInput(''); setError(false);
    update(old => startPuzzle(old, p));
  };
  return <>
    <Row style={{ flexWrap: 'wrap', gap: 2, padding: 3, borderRadius: 28, backgroundColor: colors.white,
      borderWidth: 1, borderColor: colors.line }}>
      {[
        { label: unfinished ? 'Resume daily' : today?.first ? 'Daily ✓' : 'Daily challenge',
          short: unfinished ? 'Resume' : today?.first ? 'Daily ✓' : 'Daily', press: daily, primary: true },
        { label: 'Charts', press: onCharts },
        { label: 'Replay', press: () => router.push('/replay') },
        { label: 'More & codes', short: 'More', press: () => setShow(true) },
      ].map(({ label, short, press, primary }) => <Pressable key={label} accessibilityRole="button"
        accessibilityLabel={label} onPress={press}
        style={({ pressed }) => ({ flexGrow: 1, paddingHorizontal: 5, minWidth: 48, minHeight: 48,
          alignItems: 'center', justifyContent: 'center', borderRadius: 24,
          backgroundColor: primary ? (pressed ? '#075440' : '#006B50') : pressed ? colors.selection : 'transparent' })}>
        <Label bold size={13} color={primary ? 'white' : colors.ink}>{compact ? short ?? label : label}</Label>
      </Pressable>)}
    </Row>
    <Sheet visible={show} title="Choose an exercise" onClose={() => setShow(false)}>
      <AppButton label="Five-candle practice" onPress={() => { setShow(false); onCharts(); }} />
      <Label>Daily questions change at midnight UTC. Next refresh {nextDay(now).toLocaleString()} local time. Finish a started daily first.</Label>
      <AppInput label="Challenge code" autoCapitalize="characters" value={input} maxLength={12} onChangeText={s => { setError(false); setInput(s); }} placeholder="PW21" />
      {error && <Label>Unknown code. Check the four characters on your friend’s card.</Label>}
      <AppButton label="Open code" variant="secondary" onPress={() => choose(input)} />
      <Label bold size={17}>Extra practice</Label>
      <Label muted>Pick a topic or review an earlier attempt. Extra practice stays separate from the daily count.</Label>
      {show && puzzles.map(p => <Pressable key={p.id} accessibilityRole="button" onPress={() => choose(p.id)} style={{ minHeight: 56, justifyContent: 'center' }}>
        <View style={{ gap: 4 }}><Label bold>{p.id} · {p.topic}{log.attempts[p.id]?.first ? ' ✓' : ''}</Label><Label muted>{p.question}</Label></View>
      </Pressable>)}
    </Sheet>
  </>;
}
