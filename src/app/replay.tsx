import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, useWindowDimensions, View } from 'react-native';
import { AppButton, AppInput, Chip, ConfirmationDialog, ErrorState, Label, LoadingState, Row, Sheet } from '../components/design';
import { fixedPreview, LockedLeverage, LotControls } from '../components/LotControls';
import { contractFor } from '../lib/contracts';
import { positionSize, readLots } from '../lib/tradeLabels';
import { PracticeAction, PracticeScreen } from '../components/PracticeScreen';
import { ReferenceCard } from '../components/reference';
import { TradingChart } from '../components/TradingChart';
import { pickChartUpload } from '../lib/chartUploads';
import { assets, marketTimeframes, money, type MarketTimeframe } from '../lib/market';
import { practiceNumber } from '../lib/practiceNumber';
import { importReplay, replayFee, watchDecision, type ReplayAction, type ReplayData, type ReplayDecision, type ReplayEvent } from '../lib/replay';
import { replaceReplay, restoreReplay, saveReplayStep, type ReplaySession } from '../lib/replaySession';
import { useWorkspace } from '../lib/workspace';

const wrap = { flexWrap: 'wrap', justifyContent: 'flex-start' } as const;
const utc = (time: number) => new Date(time).toISOString().replace('T', ' ').replace('.000Z', ' UTC');
const actionLabel = (am: boolean) => am
  ? { buy: 'ግዢ', sell: 'ሽያጭ', wait: 'ጠብቅ', close: 'ዝጋ', hold: 'ክፍት ይቆይ', watch: 'ተመልከት' }
  : { buy: 'Buy', sell: 'Sell', wait: 'Wait', close: 'Close', hold: 'Hold', watch: 'Watch' };
const resultsAm: Record<string, string> = {
  'No order placed': 'ትዕዛዝ አልተሰጠም።',
  'Kept position open': 'ግብይቱ ክፍት ነው።',
  'Filled at revealed open': 'በታየው የመክፈቻ ዋጋ ተፈጽሟል።',
  'Skipped at open. The new price invalidated the levels or cash check.': 'አዲሱ ዋጋ ከገደቦቹ ወይም ከሂሳቡ ጋር ስላልተስማማ ትዕዛዙ ተሰርዟል።',
  'Ambiguous. Both levels were touched. This order and its fees are excluded.': 'ሁለቱም ዋጋዎች ስለተነኩ ቅደም ተከተሉ አልታወቀም። ትዕዛዙና ክፍያዎቹ አይቆጠሩም።',
  'Manual exit at open': 'በመክፈቻ ዋጋ በእጅ ተዘግቷል።',
  'Stop at open': 'በመክፈቻ ዋጋ የኪሳራ ገደቡ ደርሷል።',
  'Target at open': 'በመክፈቻ ዋጋ የትርፍ ግቡ ደርሷል።',
  'Stop touched': 'የኪሳራ ገደቡ ደርሷል።',
  'Target touched': 'የትርፍ ግቡ ደርሷል።',
};

export default function Replay() {
  const { storageScope, loaded, completedReplay, update, language } = useWorkspace();
  const am = language === 'am';
  const { height } = useWindowDimensions();
  const [session, setSession] = useState<ReplaySession | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<'decide' | 'import' | 'restart' | 'sample' | 'log' | null>(null);
  const lock = useRef(false);
  const active = useRef(false);
  const watching = useRef(false);
  const play = useCallback((next: boolean) => { watching.current = next; setPlaying(next); }, []);

  useEffect(() => {
    let mounted = true;
    restoreReplay(storageScope).then(value => { if (mounted) setSession(value); }).catch(() => {
      if (mounted) setError('Could not restore this replay. Your saved copy is unchanged.');
    });
    return () => { mounted = false; };
  }, [attempt, storageScope]);
  // Only restored or successfully persisted final frames are eligible.
  useEffect(() => {
    if (loaded && !completedReplay && session?.scope === storageScope && session.frame.finished) {
      update({ completedReplay: true });
    }
  }, [completedReplay, loaded, session, storageScope, update]);
  useFocusEffect(useCallback(() => {
    active.current = true;
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') play(false); });
    return () => { active.current = false; play(false); subscription.remove(); };
  }, [play]));

  const apply = useCallback(async (change: ReplayDecision | 'restart' | 'sample' | ReplayData) => {
    if (lock.current || !session || !active.current || AppState.currentState !== 'active') return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const next = change === 'sample' ? await replaceReplay(storageScope, undefined, session)
        : typeof change === 'object' && 'candles' in change ? await replaceReplay(storageScope, change, session)
        : await saveReplayStep(storageScope, session, change);
      if (next.frame.finished || change !== watchDecision) play(false);
      setSession(next);
      setPanel(null);
    } catch (e) {
      play(false);
      setError(e instanceof Error && e.message ? e.message : 'Could not save the decision. Please try again.');
    } finally { lock.current = false; setBusy(false); }
  }, [play, session, storageScope]);

  useEffect(() => {
    if (!playing || busy || !session || session.frame.finished) return;
    const timer = setTimeout(() => { if (watching.current) void apply(watchDecision); }, 1600 / speed);
    return () => clearTimeout(timer);
  }, [apply, busy, playing, session, speed]);

  const close = () => { if (!busy) { setPanel(null); setError(''); } };
  const open = (next: typeof panel) => { play(false); setPanel(next); setError(''); };
  if (!session) return <PracticeScreen title="Decision replay" back="analyse">
    {error ? <ErrorState message={error} retry={() => { setError(''); setAttempt(n => n + 1); }} /> : <LoadingState />}
  </PracticeScreen>;

  const { frame, data } = session;
  const { asset, candles, indicators, wallet, events, finished } = frame;
  const last = candles[candles.length - 1];
  const position = wallet.position;
  const latest = events[events.length - 1];
  return <PracticeScreen title="Decision replay" back="analyse">
    <ReferenceCard style={{ padding: 12, gap: 8 }}>
      <Label bold size={12}>{data.simulated ? 'SIMULATED PRACTICE' : 'USER-SUPPLIED · UNVERIFIED'} · {data.source}</Label>
      <Label bold size={21}>{asset.symbol} · {data.timeframe} · {last.close}</Label>
      <Label muted size={12}>Closed {utc(frame.clock)} · {candles.length} revealed</Label>
      <TradingChart key={data.id + (events.length ? '-started' : '')} referenceUI asset={asset} plotHeight={Math.min(260, height * 0.29)}
        external={{ candles, timeframe: data.timeframe, loading: false, error: '', onRetry: () => {}, sample: data.simulated, forming: false, initialMode: 'Candles', replay: true }} />
      <Label size={12}>Open {last.open} · High {last.high} · Low {last.low} · Close {last.close}</Label>
      <Label size={13}>{frame.observation}</Label>
      {indicators ? <Label muted size={12}>RSI 14 · {indicators.rsi14.toFixed(1)}    EMA 20 · {indicators.ema20.toFixed(asset.precision)}    ATR 14 · {indicators.atr14.toFixed(asset.precision)}</Label>
        : <Label muted size={12}>RSI, EMA and ATR appear after 60 completed candles.</Label>}
      {finished ? <Label bold>Replay complete. {position ? 'The open position has no later fill price and stays unscored.' : 'Review your decisions below.'}</Label> : <>
        {!position && <>
          <Row style={wrap}>
            <PracticeAction compact icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} disabled={!playing && busy} onPress={() => play(!playing)} />
            <AppButton compact variant="secondary" label="Next candle" disabled={playing || busy} onPress={() => void apply(watchDecision)} />
          </Row>
          <Row style={wrap}><Label size={12} bold>Speed</Label>{[0.5, 1, 2, 4].map(rate => <Chip key={rate} selected={rate === speed} label={rate + '×'} onPress={() => setSpeed(rate)} />)}</Row>
          <Label muted size={12}>Play and Next candle record “Watch” before each reveal. Your reason is to observe without trading.</Label>
        </>}
        <AppButton label={am ? (position ? 'ክፍት ይቆይ ወይስ ይዘጋ?' : 'ውሳኔ ይመዝግቡ') : position ? 'Decide to hold or close' : 'Record a decision'} variant={!position ? 'secondary' : 'primary'} disabled={busy} onPress={() => open('decide')} />
      </>}
    </ReferenceCard>
    {!!error && !panel && <ErrorState message={error} />}
    {latest && <ReferenceCard><DecisionSummary symbol={asset.symbol} am={am} event={latest} /><AppButton variant="secondary" label={am ? 'የውሳኔ ታሪክ' : 'Decision history'} onPress={() => open('log')} /></ReferenceCard>}
    <ReferenceCard>
      <Label bold size={17}>{am ? 'የድጋሚ ልምምድ ሂሳብ · ምናባዊ ብቻ' : 'Replay wallet · Virtual only'}</Label>
      <Label bold size={24}>{money(wallet.equity)} {am ? 'የሂሳብ ዋጋ' : 'equity'}</Label>
      <Label>{am ? 'ያለዎት' : 'Available'} {money(wallet.cash)} · {am ? 'ክፍያዎች' : 'Fees'} {replayFee(wallet.fees)}</Label>
      <Label>{wallet.closed} {am ? 'የተዘጉ · የተጣራ' : 'closed · Net'} {money(wallet.realized)} · {wallet.ambiguous} {am ? 'ያልተለዩ' : 'ambiguous'}</Label>
      {position && <Label>{actionLabel(am)[position.direction]} · {positionSize(position, am)} · {am ? 'መክፈቻ' : 'Entry'} {position.entry} · {position.automatic ? (am ? 'ራስ-ሰር' : 'Automatic exits') : (am ? 'በእጅ' : 'Manual exits')} · {am ? 'ገደብ' : 'Stop'} {position.stopLoss ?? '—'} · {am ? 'ግብ' : 'Target'} {position.takeProfit ?? '—'}</Label>}
      <Label muted size={12}>{am ? 'በ$10,000 ይጀምራል። ሰዓቱ የሚቀጥለው ሻማ ሲታይ ብቻ ነው። ውሳኔዎችና ውሂብ በዚህ መሣሪያ ለዚህ ተማሪ ብቻ ይቀመጣሉ።' : 'Starts with $10,000. The replay clock advances only when a candle is revealed. Decisions and data stay on this device for this learner.'}</Label>
    </ReferenceCard>
    <Row style={wrap}>
      <AppButton label="Restart" compact variant="secondary" disabled={busy} onPress={() => open('restart')} />
      <AppButton label="Import CSV or JSON" compact variant="secondary" disabled={busy} onPress={() => open('import')} />
      {!data.simulated && <AppButton label="Use simulated example" variant="secondary" disabled={busy} onPress={() => open('sample')} />}
    </Row>
    <ConfirmationDialog visible={panel === 'restart' || panel === 'sample'} onClose={close} title={panel === 'sample' ? 'Switch to the example?' : 'Restart replay?'}
      detail="This replaces the current replay and its decision log. Your normal wallet and learning progress stay unchanged." onConfirm={() => { const replacement = panel === 'sample'; setPanel(null); void apply(replacement ? 'sample' : 'restart'); }} />
    <Sheet visible={panel === 'decide'} title={am ? 'ከቀጣዩ ሻማ በፊት' : 'Before the next candle'} closeLabel={am ? 'ዝጋ' : undefined} onClose={close}>
      {panel === 'decide' && <DecisionForm am={am} frame={frame} onSave={value => void apply(value)} busy={busy} error={error} />}
    </Sheet>
    <Sheet visible={panel === 'import'} title="Local replay" onClose={close}>
      {panel === 'import' && <ImportForm onSave={file => void apply(file)} busy={busy} error={error} />}
    </Sheet>
    <Sheet visible={panel === 'log'} title={am ? 'የመነሻ ውሳኔዎች' : 'Original decisions'} closeLabel={am ? 'ዝጋ' : undefined} onClose={close}>{panel === 'log' && <History symbol={asset.symbol} am={am} events={events} />}</Sheet>
  </PracticeScreen>;
}

function DecisionForm({ frame, onSave, busy, error, am }: { am: boolean; frame: ReplaySession['frame']; onSave: (choice: ReplayDecision) => void; busy: boolean; error: string }) {
  const { asset, wallet } = frame;
  const [action, choose] = useState<ReplayAction>(wallet.position ? 'hold' : 'wait');
  const [reason, setReason] = useState('');
  const [size, setSize] = useState(contractFor(asset.symbol).minLots.toFixed(2));
  const { quantity } = readLots(asset.symbol, size);
  const [automatic, setAutomatic] = useState(false);
  const [stop, setStop] = useState('');
  const [target, setTarget] = useState('');
  const opening = action === 'buy' || action === 'sell';
  const stopLoss = stop.trim() ? practiceNumber(stop) : undefined;
  const takeProfit = target.trim() ? practiceNumber(target) : undefined;
  const preview = opening ? fixedPreview(asset, action, quantity, wallet.cash, am, stopLoss, takeProfit) : null;
  const missingLevel = opening && automatic && (stopLoss === undefined || takeProfit === undefined);
  const blocked = busy || !reason.trim() || (opening && (!preview || 'error' in preview || missingLevel));
  const actions: ReplayAction[] = wallet.position ? ['hold', 'close'] : ['wait', 'buy', 'sell'];
  return <>
    <Label bold>{asset.symbol} · {am ? 'የመጨረሻ መዝጊያ' : 'Last close'} {asset.price}</Label>
    {wallet.position && <Label>{actionLabel(am)[wallet.position.direction]} {positionSize(wallet.position, am)} · {am ? 'መክፈቻ' : 'Entry'} {wallet.position.entry} · {am ? 'ገደብ' : 'Stop'} {wallet.position.stopLoss ?? '—'} · {am ? 'ግብ' : 'Target'} {wallet.position.takeProfit ?? '—'}</Label>}
    <Row style={wrap}>{actions.map(a => <Chip key={a} label={actionLabel(am)[a]} selected={action === a} onPress={() => choose(a)} />)}</Row>
    <AppInput label={am ? 'ለምን ይህን ወሰኑ?' : 'Why this decision?'} value={reason} onChangeText={setReason} maxLength={96} placeholder={am ? 'ምን አስተዋሉ?' : 'What did you observe?'} />
    {opening && <>
      <LotControls symbol={asset.symbol} am={am} value={size} onChange={setSize} />
      <LockedLeverage symbol={asset.symbol} am={am} quantity={quantity} preview={preview} />
      <Row style={wrap}><Chip label={am ? 'በእጅ' : 'Manual'} selected={!automatic} onPress={() => setAutomatic(false)} /><Chip label={am ? 'ራስ-ሰር መዝጊያ' : 'Automatic exits'} selected={automatic} onPress={() => setAutomatic(true)} /></Row>
      <AppInput label={am ? (automatic ? 'የማቆሚያ ዋጋ' : 'የማቆሚያ ማስታወሻ (አማራጭ)') : automatic ? 'Stop price' : 'Stop reminder (optional)'} keyboardType="decimal-pad" value={stop} onChangeText={setStop} />
      <AppInput label={am ? (automatic ? 'የግብ ዋጋ' : 'የግብ ማስታወሻ (አማራጭ)') : automatic ? 'Target price' : 'Target reminder (optional)'} keyboardType="decimal-pad" value={target} onChangeText={setTarget} />
    </>}
    {missingLevel && <Label bold>{am ? 'ለራስ-ሰር መዝጊያ ሁለቱንም ዋጋዎች ያስገቡ።' : 'Set both levels for automatic exits.'}</Label>}
    <Label size={13}>{am ? 'ግብይቱ በቀጣዩ ሻማ መክፈቻ ዋጋ ይከፈታል ወይም በእጅ ይዘጋል። አዲሱ ዋጋ ከገደቦቹ ወይም ከሂሳቡ ጋር ካልተስማማ ትዕዛዙ ይሰረዛል። በየወገኑ 0.02% ክፍያ አለ።' : 'Entry and manual close use the next revealed open. A gap that invalidates the entry levels or cash check cancels the order. Each side costs 0.02%.'}</Label>
    <Label size={13}>{(wallet.position?.automatic ?? (opening && automatic))
      ? (am ? 'ዋጋው ገደቡን አልፎ ከከፈተ በመክፈቻው ዋጋ ይዘጋል። አንዱን ገደብ ብቻ ከነካ በዚያ ዋጋ ይዘጋል። ሁለቱንም ነክቶ ቅደም ተከተሉ ካልታወቀ ግብይቱና ክፍያዎቹ አይቆጠሩም።' : 'On each reveal, a gap through a level exits at the available open. A single touch exits at that level. If both levels are touched and order is unknown, the entire trade and fees are excluded as ambiguous.')
      : (am ? 'በእጅ ለመዝጋት የተቀመጡ ገደቦች ማስታወሻዎች ናቸው። «ዝጋ» ሲመርጡ ብቻ ይዘጋል።' : 'Manual levels are reminders. Only choosing Close schedules a manual exit.')}
      {' '}{am ? 'ሲቆም ግብይት አይፈጸምም። መጨረሻ ላይ ክፍት የሆኑት አይቆጠሩም።' : 'No fills occur while paused. Positions still open at the end remain unscored.'}</Label>
    {!!error && <ErrorState message={error} />}
    <PracticeAction label={am ? 'ውሳኔውን አስቀምጥና ሻማውን አሳይ' : 'Save decision and reveal'} disabled={blocked} busy={busy} onPress={() => {
      if (!blocked) onSave({ action, reason, ...(opening ? { quantity, automatic, stopLoss, takeProfit } : {}) });
    }} />
  </>;
}

function ImportForm({ onSave, busy, error }: { onSave: (file: ReplayData) => void; busy: boolean; error: string }) {
  const [symbol, setSymbol] = useState('');
  const [timeframe, setTimeframe] = useState<MarketTimeframe>();
  const [timezone, setTimezone] = useState('');
  const [source, setSource] = useState('');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState('');
  const pick = async () => {
    setPicking(true);
    try {
      const file = await pickChartUpload({ allowImages: false });
      if (!file) return;
      if (!file.text?.trim()) throw new Error('The chosen file has no candle data.');
      setText(file.text);
      setFileName(file.name);
      setProblem('');
    } catch (e) {
      // A failed replacement must not silently leave a different file armed.
      if (fileName) { setText(''); setFileName(''); }
      setProblem(e instanceof Error ? e.message : 'Could not open this file.');
    }
    finally { setPicking(false); }
  };
  const submit = () => {
    if (!timeframe) { setProblem('Choose a timeframe.'); return; }
    try { setProblem(''); onSave(importReplay(text, { symbol, timeframe, source, timezone: timezone.trim().toUpperCase() })); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Invalid file. Check the format.'); }
  };
  return <>
    <Label size={13}>Use 60 to 5,000 consecutive completed candles, up to 1 MiB. CSV header time,open,high,low,close or a JSON array of objects with those keys. Use ISO times with explicit offsets or Unix seconds or milliseconds in UTC.</Label>
    <Label bold>Symbol</Label>
    <Row style={wrap}>{assets.map(a => <Chip key={a.symbol} label={a.symbol} selected={symbol === a.symbol} onPress={() => setSymbol(a.symbol)} />)}</Row>
    <Label bold>Timeframe</Label>
    <Row style={wrap}>{marketTimeframes.map(t => <Chip key={t} label={t} selected={timeframe === t} onPress={() => setTimeframe(t)} />)}</Row>
    <AppInput label="Timezone" placeholder="UTC or +03:00" value={timezone} onChangeText={setTimezone} maxLength={6} />
    <AppInput label="Source" placeholder="Where did these bars come from?" value={source} onChangeText={setSource} maxLength={64} />
    <AppButton label={text ? 'Choose a different file' : 'Choose CSV or JSON'} variant="secondary" busy={picking} onPress={() => void pick()} />
    {fileName ? <Label bold>Selected file · {fileName}</Label> : <AppInput label="Or paste CSV or JSON" multiline value={text} style={{ maxHeight: 110 }} onChangeText={setText} />}
    {!!text && <AppButton label="Clear selected data" variant="ghost" onPress={() => { setText(''); setFileName(''); setProblem(''); }} />}
    <Label size={13}>User-supplied data is unverified. Import replaces the current replay and decisions. Only normalized bars, declarations and decisions are saved locally. No upload.</Label>
    {!!(problem || error) && <ErrorState message={problem || error} />}
    <PracticeAction label="Replace replay with this file" busy={busy} disabled={!text || picking} onPress={submit} />
  </>;
}

function DecisionSummary({ event, am, symbol }: { event: ReplayEvent; am: boolean; symbol: string }) {
  return <View style={{ gap: 5 }}>
    <Label muted size={12}>{utc(event.decidedAt)}</Label>
    <Label bold>{actionLabel(am)[event.decision.action]} · {event.decision.reason}</Label>
    {event.decision.action === 'watch' && <Label size={12}>{event.decision.repeat ?? 1} {am ? 'ታይተዋል' : 'observed'}</Label>}
    {event.decision.quantity !== undefined && <Label size={12}>{positionSize({ symbol, quantity: event.decision.quantity }, am)} · {event.decision.automatic ? (am ? 'ራስ-ሰር' : 'Automatic') : (am ? 'በእጅ' : 'Manual')} · {am ? 'ገደብ' : 'Stop'} {event.decision.stopLoss ?? '—'} · {am ? 'ግብ' : 'Target'} {event.decision.takeProfit ?? '—'}</Label>}
    <Label>{am ? resultsAm[event.message] ?? event.message : event.message}</Label>
    {event.entry !== undefined && <Label>{am ? 'መክፈቻ' : 'Entry'} {event.entry} · {am ? 'ክፍያ' : 'Fee'} {replayFee(event.entryFee!)}</Label>}
    {event.exit !== undefined && <Label>{am ? 'መዝጊያ' : 'Exit'} {event.exit} · {am ? 'ክፍያ' : 'Fee'} {replayFee(event.exitFee!)} · {am ? 'የተጣራ' : 'Net'} {money(event.net!)}</Label>}
  </View>;
}

function History({ events, am, symbol }: { events: ReplayEvent[]; am: boolean; symbol: string }) {
  const [offset, setOffset] = useState(0);
  return <>
    {events.slice(Math.max(0, events.length - offset - 10), events.length - offset).reverse().map(e => <DecisionSummary symbol={symbol} am={am} key={e.decidedAt} event={e} />)}
    {!!offset && <AppButton label="Newer" variant="secondary" onPress={() => setOffset(offset - 10)} />}
    {offset + 10 < events.length && <AppButton label="Older" variant="secondary" onPress={() => setOffset(offset + 10)} />}
  </>;
}
