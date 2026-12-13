import { router } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { assets, money } from '../lib/market';
import type { Position, Reflection } from '../lib/simulator';
import { filterJournal, journalFilters, reflectionLabels, tradeExplanation, weeklyReview, type JournalFilter } from '../lib/tradeJournal';
import { useWorkspace } from '../lib/workspace';
import { AppButton, AppInput, Chip, EmptyState, ErrorState, GlassCard, Label, Row } from './design';
import { TradeCoach } from './TradeCoach';

type Recommendation = ReturnType<typeof tradeExplanation>['next'];
function Exercise({ next }: { next: Recommendation }) {
  return <AppButton label={next.label} compact icon="arrow-forward" onPress={() => next.number === 67
    ? router.push({ pathname: '/puzzle', params: { code: 'PW21' } })
    : router.push({ pathname: '/mini-lesson', params: { number: String(next.number) } })} />;
}

function WeeklyReview({ history }: { history: Position[] }) {
  const week = useMemo(() => weeklyReview(history), [history]);
  return <GlassCard>
    <Label bold size={20}>Weekly review</Label>
    <Label muted>Last 7 days · {week.count} closed virtual trades</Label>
    {week.count === 0 ? <Label>Not enough entries yet. Close a practice trade to start this review.</Label> : <>
      <Label bold size={20}>{money(week.net)} net</Label>
      <Label>{week.fees === null ? 'Total fees unavailable · ' + week.unknownFees + ' incomplete fee records' : 'Total fees ' + money(week.fees)}</Label>
      <Label bold>What you reported</Label>
      <Label>{week.adherence === null ? 'Plan adherence · Not enough entries yet'
        : 'Plan followed on ' + week.kept + ' of ' + week.answered + ' answered entries (' + week.adherence.toFixed(1) + '%)'}</Label>
      <Label>Changed plan {week.changed} · No plan {week.none}</Label>
      <Label muted>Skipped {week.skipped} · Missing {week.missing}</Label>
      <Label bold>What the numbers show</Label>
      <Label>{week.reconciled ? 'Fees reversed a gain · ' + week.feeReversals + ' of ' + week.reconciled + ' complete records' : 'Fee impact unavailable for older trades'}</Label>
      <Label>{week.limits ? 'Loss above limit · ' + week.exceeded + ' of ' + week.limits + ' trades with limits' : 'No recorded loss limits'}</Label>
      <Label muted size={12}>The same trade may appear in both counts. Feelings are yours to describe.</Label>
      {week.next && <Exercise next={week.next} />}
    </>}
  </GlassCard>;
}

type JournalProps = { history: Position[]; reviewId: string | null; onSelect: (id: string | null) => void };
export function TradeJournal({ history, reviewId, onSelect }: JournalProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<JournalFilter>('All');
  const [limit, setLimit] = useState(10);
  const matches = useMemo(() => filterJournal(history, search, filter), [history, search, filter]);
  const selected = reviewId && history.find(position => position.id === reviewId);
  if (selected) return <JournalEditor key={selected.id} position={selected} onBack={() => onSelect(null)} />;
  return <>
    <WeeklyReview history={history} />
    <GlassCard style={{ padding: 18 }}>
      <Label bold size={20}>Trade journal</Label>
      <Label muted size={13}>Saved on this device. Anyone using the same demo wallet can read its entries.</Label>
      <AppInput label="Search symbol, side, plans, notes or feelings" value={search} autoCorrect={false} maxLength={120}
        onChangeText={value => { setSearch(value); setLimit(10); }} />
      <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
        {journalFilters.map(value => <Chip key={value} label={value} selected={value === filter} onPress={() => { setFilter(value); setLimit(10); }} />)}
      </Row>
      {matches.length ? <Label muted>{matches.length} results</Label> : <EmptyState title="No matching entries"
        detail={history.length ? 'Clear your search or try another filter.' : 'Close a virtual position to review it here.'} />}
      {matches.slice(0, limit).map(p => <View key={p.id} style={{ gap: 8 }}>
        <Row style={{ flexWrap: 'wrap' }}><Label bold>{p.symbol} · {p.direction.toUpperCase()}</Label><Label bold>{money(p.pnl!)}</Label></Row>
        <Label muted size={13}>{new Date(p.closed!).toLocaleString()} · {p.journal ? p.journal.answer === 'skip' ? 'Skipped' : reflectionLabels[p.journal.answer] : 'Missing'}</Label>
        {!!p.journal?.note && <Label>{p.journal.note.slice(0, 110)}{p.journal.note.length > 110 ? '…' : ''}</Label>}
        <AppButton label="Explain my trade" variant="secondary" compact onPress={() => onSelect(p.id)} />
      </View>)}
      {matches.length > limit && <AppButton label="Show more entries" variant="secondary" onPress={() => setLimit(limit + 10)} />}
    </GlassCard>
  </>;
}

function duration(seconds: number | null) {
  if (seconds === null) return 'Unavailable';
  return (seconds >= 3600 ? Math.floor(seconds / 3600) + 'h ' : '') + Math.floor(seconds / 60) % 60 + 'm ' + seconds % 60 + 's';
}
// Limit subtraction noise in the explanation without rounding sub-cent amounts to zero.
const precise = (value: number) => Number(value.toPrecision(10)).toString();
function Arithmetic({ position: p }: { position: Position }) {
  const [expanded, setExpanded] = useState(false);
  const { gross, consistent } = tradeExplanation(p);
  if (p.exit === undefined || p.exitFee === undefined || gross === null || !consistent) return <Label muted>Complete arithmetic unavailable for this record.</Label>;
  const [first, last] = p.direction === 'buy' ? [p.exit, p.entry] : [p.entry, p.exit];
  return <>
    <AppButton compact label={expanded ? 'Hide arithmetic' : 'Show arithmetic'} variant="secondary" onPress={() => setExpanded(!expanded)} />
    {expanded && <>
      <Label bold>Gross in USD</Label>
      <Label>({first} − {last}) × {p.quantity}{p.symbol === 'USD/JPY' ? ' ÷ ' + p.exit : ''} ≈ {precise(gross)}</Label>
      {p.symbol === 'USD/JPY' && <Label muted size={13}>Divide the yen result by the closing yen per dollar.</Label>}
      <Label bold>Gross − entry fee − exit fee</Label>
      <Label>{precise(gross)} − {precise(p.fee)} − {precise(p.exitFee)} ≈ {precise(p.pnl!)} USD</Label>
      <Label muted size={12}>Figures are rounded for display. Each fee is charged once. Reserved capital is returned separately.</Label>
    </>}
  </>;
}

function JournalEditor({ position: p, onBack }: { position: Position; onBack: () => void }) {
  const explanation = tradeExplanation(p);
  const precision = assets.find(asset => asset.symbol === p.symbol)!.precision;
  const plan = p.entryPlan;
  return <>
    <GlassCard style={{ padding: 18 }}>
      <Label bold size={20}>Closed · {p.symbol} {p.direction.toUpperCase()}</Label>
      <Label muted>{new Date(p.closed!).toLocaleString()} · {duration(explanation.seconds)}</Label>
      <Label bold size={26}>{money(explanation.net)} net</Label>
      <Label>{p.quantity} units · Entry {p.entry.toFixed(precision)} · Actual exit {p.exit?.toFixed(precision) ?? 'unavailable'}</Label>
      <Label>Planned manual stop {p.stopLoss ?? '—'} · Target {p.takeProfit ?? '—'}</Label>
      <Label>Gross {money(explanation.gross)} · Entry fee {money(p.fee)} · Exit fee {money(p.exitFee ?? null)}</Label>
      {plan && <>
        <Label bold>Original plan at entry</Label>
        {!!plan.reason && <Label>Reason · {plan.reason}</Label>}
        {!!plan.plannedExit && <Label>Planned exit · {plan.plannedExit}</Label>}
        {plan.lossLimit !== undefined && <Label>Loss limit {money(plan.lossLimit)} · {explanation.overLimit ? 'Exceeded' : 'Within limit'}</Label>}
      </>}
    </GlassCard>
    <ReflectionForm position={p} />
    <GlassCard style={{ padding: 18 }}>
      <Label bold size={20}>Explain my trade</Label>
      <Label bold>What happened?</Label>
      <Label>{explanation.movement}</Label>
      <Label bold>What changed the result?</Label>
      <Label>{explanation.impact}</Label>
      <Arithmetic position={p} />
      <Label bold>What should I practice next?</Label>
      <Exercise next={explanation.next} />
      {explanation.facts && <TradeCoach facts={explanation.facts} />}
    </GlassCard>
    <AppButton label="Weekly review and journal" variant="secondary" onPress={onBack} />
  </>;
}

function ReflectionForm({ position: p }: { position: Position }) {
  const { saveJournal } = useWorkspace();
  const [answer, setAnswer] = useState(p.journal?.answer);
  const [note, setNote] = useState(p.journal?.note ?? '');
  const [emotion, setEmotion] = useState(p.journal?.emotion);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const persist = async (value: Reflection['answer'] | null) => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await saveJournal(p.id, value === null ? null : { answer: value, note: note.trim(), emotion });
      setAnswer(value ?? undefined);
      if (value === null) { setNote(''); setEmotion(undefined); }
      setDeleting(false);
      setNotice(value === null ? 'Journal entry deleted. Trade history is unchanged.' : 'Saved on this device.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save. Please try again.');
    } finally { pending.current = false; setSaving(false); }
  };
  return <GlassCard style={{ padding: 18 }}>
    <Label bold size={18}>Did you follow your plan?</Label>
    <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      {(Object.keys(reflectionLabels) as Reflection['answer'][]).map(value =>
        <Chip key={value} label={reflectionLabels[value]} selected={answer === value} onPress={() => {
          if (!pending.current) { setAnswer(value); setNotice(''); }
        }} />)}
    </Row>
    <AppInput label="Private note (optional)" autoCorrect={false} spellCheck={false} multiline value={note} editable={!saving} maxLength={1000}
      onChangeText={text => { setNote(text); setNotice(''); }} />
    <Label muted size={13}>On this device only. Anyone using the same demo wallet can read its notes.</Label>
    <Label bold size={13}>How did you feel? Optional · Tap again to clear</Label>
    <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      {['Calm', 'Curious', 'Unsure', 'Rushed', 'Frustrated'].map(tag => <Chip key={tag} label={tag} selected={emotion === tag} onPress={() => {
        if (!pending.current) { setEmotion(emotion === tag ? undefined : tag); setNotice(''); }
      }} />)}
    </Row>
    <AppButton label="Save reflection" busy={saving} disabled={!answer || deleting} onPress={() => answer && persist(answer)} />
    {!!notice && <View accessibilityRole="alert"><Label>{notice}</Label></View>}
    {!!error && <ErrorState message={error} />}
    {(p.entryPlan || p.journal) && (deleting ? <>
      <Label>Delete the original plan, note, answer and feeling? The trade, targets and amounts stay in your history.</Label>
      <AppButton label="Confirm deletion" variant="danger" disabled={saving} onPress={() => persist(null)} />
      <AppButton label="Cancel" variant="secondary" disabled={saving} onPress={() => setDeleting(false)} />
    </> : <AppButton label="Delete journal entry" variant="ghost" compact disabled={saving} onPress={() => setDeleting(true)} />)}
  </GlassCard>;
}
