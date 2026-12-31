import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { assets, money } from '../lib/market';
import { exitLabel, positionSize } from '../lib/tradeLabels';
import type { Position, Reflection } from '../lib/simulator';
import { studyQuestions, type StudyTopic } from '../lib/tradeCoach';
import { emotionAm, emotions, filterJournal, journalFilters, journalFiltersAm, localStudyAnswers, nextJournalChange, reflectionLabels, tradeExplanation, type JournalFilter, type JournalScope } from '../lib/tradeJournal';
import { useWorkspace } from '../lib/workspace';
import { AppButton, AppInput, Chip, EmptyState, ErrorState, GlassCard, Label, Row } from './design';
import { TradeCoach } from './TradeCoach';
import { JournalExercise, WeeklyTradeReview } from './WeeklyTradeReview';

const labelsAm: typeof reflectionLabels = { yes: 'አዎ', changed: 'ቀይሬዋለሁ', none: 'ዕቅድ አልነበረኝም', skip: 'ይዝለሉ' };
const sideLabel = (p: Position, am: boolean) => am ? (p.direction === 'buy' ? 'ግዢ' : 'ሽያጭ') : p.direction.toUpperCase();
const wrap = { flexWrap: 'wrap', justifyContent: 'flex-start', gap: 8 } as const;
type JournalProps = { history: Position[]; reviewId: string | null; onSelect: (id: string | null) => void; focused?: boolean };
export function TradeJournal({ history, reviewId, onSelect, focused = true }: JournalProps) {
  const am = useWorkspace().language === 'am';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<JournalFilter>('All');
  const [scope, setScope] = useState<JournalScope>({});
  const [drillDown, setDrillDown] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(10);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!focused || reviewId) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      if (AppState.currentState !== 'active') return;
      const time = Date.now();
      setNow(time);
      const next = nextJournalChange(history, time);
      if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next - time, 2_000_000_000));
    };
    const subscription = AppState.addEventListener('change', refresh);
    refresh();
    return () => { clearTimeout(timer); subscription.remove(); };
  }, [focused, history, reviewId]);
  const matches = useMemo(() => filterJournal(history, search, filter, scope, now), [history, search, filter, scope, now]);
  const markets = useMemo(() => [...new Set(history.map(p => p.symbol))].sort(), [history]);
  const selected = reviewId && history.find(position => position.id === reviewId);
  if (selected) return <JournalEditor key={selected.id} am={am} position={selected} onBack={() => onSelect(null)} />;
  const filterName = (value: JournalFilter) => am ? journalFiltersAm[value] : value;
  const emotionName = (value: string) => am ? emotionAm(value) : value;
  const edit = (patch: JournalScope) => { setScope({ ...scope, ...patch }); setLimit(10); };
  const clear = () => { setDrillDown(false); setScope({}); setFilter('All'); setSearch(''); setLimit(10); };
  const criteria = [filter === 'All' ? '' : filterName(filter), scope.market, scope.emotion && emotionName(scope.emotion)].filter(Boolean).join(' · ');
  const focusedList = !!(criteria || scope.days || search || drillDown);
  return <>
    {!drillDown && <WeeklyTradeReview history={history} am={am} now={now} onFocus={value => {
      setDrillDown(true); setSearch(''); setScope({ days: 7 }); setFilter(value); setLimit(10); setExpanded(false);
    }} />}
    {!!history.length && <GlassCard style={{ padding: 16 }}>
      <Label bold size={20}>{am ? 'የግብይት ማስታወሻ' : 'Trade journal'}</Label>
      <Label muted size={13}>{am ? 'ተመሳሳይ የሙከራ ሂሳብ የሚጠቀም ሰው ማስታወሻዎቹን ማንበብ ይችላል።' : 'Anyone using the same demo wallet can read its entries.'}</Label>
      <AppInput label={am ? 'ገበያ፣ አቅጣጫ፣ ዕቅድ፣ ማስታወሻ ወይም ስሜት ይፈልጉ' : 'Search symbol, side, plans, notes or feelings'} value={search} autoCorrect={false} maxLength={120}
        onChangeText={value => { setSearch(value); setLimit(10); }} />
      <Row style={wrap}>
        {([undefined, 7, 30] as const).map(days => <Chip key={days ?? 'all'} label={days ? (am ? `${days} ቀናት` : days + ' days') : (am ? 'ሁሉም ጊዜ' : 'All time')} selected={scope.days === days} onPress={() => edit({ days })} />)}
      </Row>
      <AppButton label={expanded ? (am ? 'ማጣሪያዎችን ደብቅ' : 'Hide filters') : (am ? 'በገበያ፣ በስሜትና በዕቅድ ያጣሩ' : 'Filter by market, feeling and plan')}
        compact variant="secondary" onPress={() => setExpanded(!expanded)} />
      {expanded && <>
        <Label bold>{am ? 'ገበያ' : 'Market'}</Label>
        <Row style={wrap}>{markets.map(market => <Chip key={market} label={market} selected={scope.market === market} onPress={() => edit({ market: scope.market === market ? undefined : market })} />)}</Row>
        <Label bold>{am ? 'ስሜት' : 'Feeling'}</Label>
        <Row style={wrap}>{Object.keys(emotions).map(emotion => <Chip key={emotion} label={emotionName(emotion)} selected={scope.emotion === emotion} onPress={() => edit({ emotion: scope.emotion === emotion ? undefined : emotion })} />)}</Row>
        <Label bold>{am ? 'ዕቅድና ውጤት' : 'Plan and outcome'}</Label>
        <Row style={wrap}>{journalFilters.map(value => <Chip key={value} label={filterName(value)} selected={value === filter} onPress={() => { setFilter(value); setLimit(10); }} />)}</Row>
      </>}
      {!!criteria && <Label bold>{criteria}</Label>}
      {focusedList && <AppButton compact variant="ghost" label={am ? 'ማጣሪያዎችን አጽዳና ሳምንታዊ ግምገማውን አሳይ' : 'Clear filters and show weekly review'} onPress={clear} />}
      {matches.length ? <Label muted>{matches.length} {am ? 'ውጤቶች' : 'results'}</Label> : <EmptyState title={am ? 'የሚዛመድ ማስታወሻ የለም' : 'No matching entries'}
        detail={am ? 'ፍለጋዎን ያጽዱ ወይም ሌላ ማጣሪያ ይሞክሩ።' : 'Clear your search or try another filter.'} />}
      {matches.slice(0, limit).map(p => <View key={p.id} style={{ gap: 8, borderTopWidth: 1, borderColor: '#DDE2D7', paddingTop: 16 }}>
        <Row style={{ flexWrap: 'wrap' }}><Label bold>{p.symbol} · {sideLabel(p, am)}</Label><Label bold>{money(p.pnl!)}</Label></Row>
        <Label muted size={13}>{new Date(p.closed!).toLocaleString()} · {p.journal ? p.journal.answer === 'skip' ? filterName('Skipped') : (am ? labelsAm : reflectionLabels)[p.journal.answer] : filterName('Missing')}{p.journal?.emotion ? ' · ' + emotionName(p.journal.emotion) : ''}</Label>
        {!!p.journal?.note && <Label>{p.journal.note.slice(0, 110)}{p.journal.note.length > 110 ? '…' : ''}</Label>}
        <AppButton label={am ? 'የግብይቴን ማብራሪያ አሳይ' : 'Explain my trade'} variant="secondary" compact onPress={() => onSelect(p.id)} />
      </View>)}
      {matches.length > limit && <AppButton label={am ? 'ተጨማሪ ማስታወሻዎችን አሳይ' : 'Show more entries'} variant="secondary" onPress={() => setLimit(limit + 10)} />}
    </GlassCard>}
  </>;
}

const precise = (value: number) => Number(value.toPrecision(10)).toString();
function Arithmetic({ position: p, am }: { position: Position; am: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const { gross, consistent } = tradeExplanation(p);
  if (p.exit === undefined || p.exitFee === undefined || gross === null || !consistent) return <Label muted>{am ? 'ሙሉ ስሌት አልተገኘም።' : 'Complete arithmetic unavailable for this record.'}</Label>;
  const [first, last] = p.direction === 'buy' ? [p.exit, p.entry] : [p.entry, p.exit];
  return <>
    <AppButton compact label={expanded ? (am ? 'ስሌቱን ደብቅ' : 'Hide arithmetic') : (am ? 'ስሌቱን አሳይ' : 'Show arithmetic')} variant="secondary" onPress={() => setExpanded(!expanded)} />
    {expanded && <>
      <Label bold>{am ? 'ከክፍያ በፊት በዶላር' : 'Gross in USD'}</Label>
      <Label>({first} − {last}) × {p.quantity}{p.symbol === 'USD/JPY' ? ' ÷ ' + p.exit : ''} ≈ {precise(gross)}</Label>
      {p.symbol === 'USD/JPY' && <Label muted size={13}>{am ? 'በየን የተገኘውን ውጤት በመዝጊያው የምንዛሬ ዋጋ ያካፍሉ።' : 'Divide the yen result by the closing yen per dollar.'}</Label>}
      <Label bold>{am ? 'ጠቅላላ ውጤት − የመክፈቻ ክፍያ − የመዝጊያ ክፍያ' : 'Gross − entry fee − exit fee'}</Label>
      <Label>{precise(gross)} − {precise(p.fee)} − {precise(p.exitFee)} ≈ {precise(p.pnl!)} USD</Label>
      <Label muted size={12}>{am ? 'ቁጥሮቹ ተጠጋግተዋል። እያንዳንዱ ክፍያ አንድ ጊዜ ይከፈላል። የተያዘው ገንዘብ ለብቻው ይመለሳል።' : 'Figures are rounded for display. Each fee is charged once. Reserved capital is returned separately.'}</Label>
    </>}
  </>;
}

function TradeStudy({ position: p, am }: { position: Position; am: boolean }) {
  const [topic, setTopic] = useState<StudyTopic | null>(null);
  const answers = localStudyAnswers(p, am);
  const questions = studyQuestions(p.direction, am);
  const { facts, overLimit, beyondStop, feeReversal, movement, impact } = tradeExplanation(p, am);
  return <GlassCard style={{ padding: 16 }}>
    <Label bold size={20}>{am ? 'የግብይት አሰልጣኝ' : 'Trade coach'}</Label>
    <Label muted size={12}>{am ? 'በዚህ መሣሪያ ላይ የተሰላ · ለልምምድ ብቻ' : 'Calculated on this device · Practice only'}</Label>
    <Label>{movement} {impact}</Label>
    {feeReversal && <Label bold>{am ? 'የዋጋው ለውጥ ብቻውን ክፍያዎቹን አልሸፈነም።' : 'The favorable move was smaller than the cost of opening and closing.'}</Label>}
    {overLimit && <Label bold>{am ? 'ኪሳራው ገደብዎን አልፏል። ሁለቱንም ክፍያዎች ከዕቅድዎ ጋር ያነጻጽሩ።' : 'Your net loss exceeded the recorded limit. Compare your original plan with the cost of both fees.'}</Label>}
    {beyondStop && <Label bold>{p.automaticExits ?
      (am ? 'ግብይቱ ከገደቡ አልፎ ተዘግቷል። ዋጋው በአንድ ጊዜ ገደቡን ሊያልፍ ይችላል።' : 'The exit was beyond your stop. Simulated quotes can jump across a price level.')
      : am ? 'ግብይቱ ከታቀደው ዋጋ አልፎ ተዘግቷል። የዋጋ ገደብ ማስታወሻ ብቻ ነው።' : 'The exit was beyond your recorded stop. A manual stop is a reminder. It cannot close an order for you.'}</Label>}
    <Arithmetic position={p} am={am} />
    {answers && <>
      <Label bold>{am ? 'ያለ በይነመረብ ይሞክሩ' : 'Explore offline'}</Label>
      <Row style={wrap}>
        {(Object.keys(questions) as StudyTopic[]).map(key => <Chip key={key} selected={topic === key} label={am
          ? { direction: 'አቅጣጫ', fees: 'ክፍያዎች', flat: 'ቋሚ ዋጋ', size: 'ግማሽ መጠን' }[key]
          : { direction: 'Direction', fees: 'Both fees', flat: 'Flat price', size: 'Half the size' }[key]} onPress={() => setTopic(topic === key ? null : key)} />)}
      </Row>
      {topic && <View accessibilityLiveRegion="polite" style={{ gap: 8 }}><Label bold>{questions[topic]}</Label><Label>{answers[topic]}</Label></View>}
    </>}
    {facts && answers && <TradeCoach am={am} facts={facts} answerFor={key => answers[key]} />}
  </GlassCard>;
}

function JournalEditor({ position: p, am, onBack }: { position: Position; am: boolean; onBack: () => void }) {
  const explanation = tradeExplanation(p, am);
  const precision = assets.find(asset => asset.symbol === p.symbol)!.precision;
  const plan = p.entryPlan;
  const seconds = explanation.seconds;
  return <>
    <AppButton label={am ? 'ሳምንታዊ ግምገማና ማስታወሻ' : 'Weekly review and journal'} variant="ghost" icon="arrow-back" compact onPress={onBack} />
    <GlassCard style={{ padding: 16 }}>
      <Label bold size={20}>{am ? 'ተዘግቷል' : 'Closed'} · {p.symbol} {sideLabel(p, am)}</Label>
      <Label muted size={13}>{new Date(p.closed!).toLocaleString()}{seconds !== null ? ` · ${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m ${seconds % 60}s` : ''}</Label>
      <Label bold size={26}>{money(explanation.net)} {am ? 'የተጣራ' : 'net'}</Label>
      <Label>{positionSize(p, am)} · {exitLabel(p, am)}</Label>
      <Label>{am ? 'መክፈቻ' : 'Entry'} {p.entry.toFixed(precision)} · {am ? 'የተዘጋበት' : 'Actual exit'} {p.exit?.toFixed(precision) ?? '—'}</Label>
      <Label>{am ? 'የታቀደ ማቆሚያ' : p.automaticExits ? 'Automatic stop' : 'Planned manual stop'} {p.stopLoss ?? '—'} · {am ? 'ግብ' : 'Target'} {p.takeProfit ?? '—'}</Label>
      <Label>{am ? 'ከክፍያ በፊት' : 'Gross'} {money(explanation.gross)} · {am ? 'የመክፈቻ ክፍያ' : 'Entry fee'} {money(p.fee)} · {am ? 'የመዝጊያ ክፍያ' : 'Exit fee'} {money(p.exitFee ?? null)}</Label>
      <Label bold>{am ? 'ዕቅዱን መከተል' : 'Plan adherence'}</Label>
      <Label>{p.journal && p.journal.answer !== 'skip'
        ? (am ? 'የእርስዎ ግምገማ · ' : 'Your reflection · ') + (am ? labelsAm : reflectionLabels)[p.journal.answer]
        : plan || p.stopLoss !== undefined || p.takeProfit !== undefined
          ? (am ? 'ግምገማ አልተመዘገበም። የታቀደውን ከተፈጸመው መውጫ ጋር ያነጻጽሩ።' : 'No reflection recorded. Compare your planned and actual exits.')
          : (am ? 'በመግቢያ ጊዜ የተቀመጠ ዕቅድ የለም።' : 'No entry plan recorded.')}</Label>
      {plan && <>
        <Label bold>{am ? 'የመነሻ ዕቅድ' : 'Original plan at entry'}</Label>
        {!!plan.reason && <Label>{am ? 'ምክንያት' : 'Reason'} · {plan.reason}</Label>}
        {!!plan.plannedExit && <Label>{am ? 'የታቀደ መውጫ' : 'Planned exit'} · {plan.plannedExit}</Label>}
        {plan.lossLimit !== undefined && <Label>{am ? 'የኪሳራ ገደብ' : 'Loss limit'} {money(plan.lossLimit)} · {explanation.overLimit ? (am ? 'አልፏል' : 'Exceeded') : (am ? 'በገደቡ ውስጥ' : 'Within limit')}</Label>}
      </>}
      <JournalExercise am={am} next={explanation.next} />
    </GlassCard>
    <TradeStudy am={am} position={p} />
    <ReflectionForm am={am} position={p} />
    <AppButton label={am ? 'ወደ ማስታወሻ ተመለስ' : 'Back to journal'} variant="secondary" onPress={onBack} />
  </>;
}

function ReflectionForm({ position: p, am }: { position: Position; am: boolean }) {
  const { saveJournal } = useWorkspace();
  const [answer, setAnswer] = useState(p.journal?.answer);
  const [note, setNote] = useState(p.journal?.note ?? '');
  const [emotion, setEmotion] = useState(p.journal?.emotion);
  const [deleting, setDeleting] = useState<object | null>(null);
  const deletion = useRef<object | null>(null);
  useEffect(() => () => { deletion.current = null; }, []);
  const cancel = () => { deletion.current = null; setDeleting(null); };
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const persist = async (value: Reflection['answer'] | null) => {
    if (pending.current || (value === null && (!deleting || deletion.current !== deleting))) return;
    pending.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await saveJournal(p.id, value === null ? null : { answer: value, note: note.trim(), emotion });
      setAnswer(value ?? undefined);
      if (value === null) { setNote(''); setEmotion(undefined); }
      cancel();
      setNotice(value === null ? (am ? 'ማስታወሻው ተሰርዟል። የግብይት ታሪኩ አልተቀየረም።' : 'Journal entry deleted. Trade history is unchanged.') : (am ? 'በዚህ መሣሪያ ላይ ተቀምጧል።' : 'Saved on this device.'));
    } catch (reason) {
      setError(am ? 'ማስቀመጥ አልተቻለም። እንደገና ይሞክሩ።' : reason instanceof Error ? reason.message : 'Unable to save. Please try again.');
    } finally { pending.current = false; setSaving(false); }
  };
  return <GlassCard style={{ padding: 18 }}>
    <Label bold size={18}>{am ? 'ዕቅድዎን ተከትለዋል?' : 'Did you follow your plan?'}</Label>
    <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      {(Object.keys(reflectionLabels) as Reflection['answer'][]).map(value =>
        <Chip key={value} label={(am ? labelsAm : reflectionLabels)[value]} selected={answer === value} onPress={() => {
          if (!pending.current && !deleting) { setAnswer(value); setNotice(''); }
        }} />)}
    </Row>
    <AppInput label={am ? 'የግል ማስታወሻ (አማራጭ)' : 'Private note (optional)'} autoCorrect={false} spellCheck={false} multiline value={note} editable={!saving && !deleting} maxLength={1000}
      onChangeText={text => { setNote(text); setNotice(''); }} />
    <Label muted size={13}>{am ? 'የሙከራ ሂሳቡን የሚጠቀም ሰው ማስታወሻዎን ማንበብ ይችላል። የመለያ ምትኬ ከመረጡ ማስታወሻው ይካተታል። ወደ AI አይላክም።' : 'Anyone using the same demo wallet can read its notes. Optional account backups include journal entries. AI reviews exclude them.'}</Label>
    <Label bold size={13}>{am ? 'ምን ተሰማዎት? አማራጭ ነው። ለማጥፋት እንደገና ይንኩ።' : 'How did you feel? Optional · Tap again to clear'}</Label>
    <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      {Object.keys(emotions).map(tag => <Chip key={tag} label={am ? emotions[tag] : tag} selected={emotion === tag} onPress={() => {
        if (!pending.current && !deleting) { setEmotion(emotion === tag ? undefined : tag); setNotice(''); }
      }} />)}
    </Row>
    <AppButton label={am ? 'ማስታወሻውን አስቀምጥ' : 'Save reflection'} busy={saving} disabled={!answer || !!deleting} onPress={() => answer && persist(answer)} />
    {!!notice && <View accessibilityRole="alert"><Label>{notice}</Label></View>}
    {!!error && <ErrorState message={error} />}
    {(p.entryPlan || p.journal) && (deleting ? <>
      <Label>{am ? 'የመነሻው ዕቅድ፣ ማስታወሻ፣ መልስና ስሜት ይሰረዙ? ግብይቱ፣ ግቦቹና መጠኖቹ በታሪክዎ ውስጥ ይቀራሉ።' : 'Delete the original plan, note, answer and feeling? The trade, targets and amounts stay in your history.'}</Label>
      <AppButton label={am ? 'መሰረዙን አረጋግጥ' : 'Confirm deletion'} variant="danger" disabled={saving} onPress={() => persist(null)} />
      <AppButton label={am ? 'ይቅር' : 'Cancel'} variant="secondary" disabled={saving} onPress={cancel} />
    </> : <AppButton label={am ? 'ማስታወሻውን ሰርዝ' : 'Delete journal entry'} variant="ghost" compact disabled={saving} onPress={() => { deletion.current = {}; setDeleting(deletion.current); }} />)}
  </GlassCard>;
}
