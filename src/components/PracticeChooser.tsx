import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { beginDaily, dailyStatus, nextDay, startPuzzle, type PracticeLog } from '../lib/practiceLog';
import { puzzleByCode, puzzles } from '../lib/puzzles';
import { AppButton, AppInput, Label, Row, Sheet } from './design';

export function PracticeChooser({ log, update, onCharts }: {
  log: PracticeLog; update: (change: (old: PracticeLog) => PracticeLog) => void; onCharts: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [show, setShow] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(clock);
  }, []);
  const { unfinished, today } = dailyStatus(log, now);
  const daily = () => { update(old => beginDaily(old, new Date())); setShow(false); };
  const choose = (code: string) => {
    const p = puzzleByCode(code);
    if (!p) { setError(true); return; }
    setShow(false); setInput(''); setError(false);
    update(old => startPuzzle(old, p));
  };
  return <>
    <Row style={{ flexWrap: 'wrap', gap: 4 }}>
      {[
        { label: unfinished ? 'Resume daily' : today?.first ? 'Daily ✓' : 'Daily challenge', press: daily, primary: true },
        { label: 'Replay', press: () => router.push('/replay') },
        { label: 'More & codes', press: () => setShow(true) },
      ].map(({ label, press, primary }) => <Pressable key={label} accessibilityRole="button" onPress={press}
        style={({ pressed }) => ({ paddingHorizontal: 10, minHeight: 48, justifyContent: 'center', borderRadius: 24,
          backgroundColor: pressed ? '#DEF4AD' : primary ? '#C8F169' : 'transparent' })}>
        <Label bold size={13}>{label}</Label>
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
