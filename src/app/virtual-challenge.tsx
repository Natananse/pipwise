import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppButton, AppInput, Chip, ConfirmationDialog, ErrorState, Label, LoadingState, Row, Sheet } from '../components/design';
import { fixedPreview, LockedLeverage, LotControls } from '../components/LotControls';
import { contractFor } from '../lib/contracts';
import { positionSize, readLots } from '../lib/tradeLabels';
import { PracticeAction, PracticeScreen } from '../components/PracticeScreen';
import { ReferenceCard, referenceColors as c } from '../components/reference';
import { demoMarket } from '../lib/demoMarket';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { assets, money } from '../lib/market';
import { practiceNumber } from '../lib/practiceNumber';
import { exitBreakdown, pnl, summary, type Direction, type Position } from '../lib/simulator';
import { challengeBalances, challengeFees, challengeLevels, challengeQuote, challengeTitle, exampleRules, validRules, type ChallengeRules, type ChallengeRun } from '../lib/virtualChallenge';
import { useWorkspace } from '../lib/workspace';
import { useVirtualChallenge } from '../lib/virtualChallengeProvider';

const wrap = { flexWrap: 'wrap', justifyContent: 'flex-start' } as const;
const utc = (time: number) => new Date(time).toISOString().replace('T', ' ').replace('Z', ' UTC');
const side = (direction: Direction, am: boolean) => am ? (direction === 'buy' ? 'ግዢ' : 'ሽያጭ') : direction === 'buy' ? 'Buy' : 'Sell';
const currentQuote = () => challengeQuote(demoMarket.getSnapshot());

export default function VirtualChallenge() {
  const { store, ready, current, archives, error, archiving } = useVirtualChallenge();
  const [reset, setReset] = useState('');
  const [issue, setIssue] = useState('');
  const [report, setReport] = useState<ChallengeRun | null>(null);
  const [more, setMore] = useState(5);
  const [loading, setLoading] = useState(false);
  const lookup = async (id: string) => {
    setIssue(''); setLoading(true);
    try { setReport(await store.report(id)); }
    catch { setIssue('This saved report could not be verified. Try opening it again.'); }
    finally { setLoading(false); }
  };
  const archive = () => {
    try { void store.archiveConfirmed(reset); }
    catch { setIssue('Wait for any pending changes to save, then try again.'); }
    setReset('');
  };
  return <PracticeScreen title={challengeTitle} back="top">
    {!!error && <ErrorState message={error} retry={() => void store.retry()} />}
    {!ready || archiving ? !error && <LoadingState /> : current ? <>
      <RunSummary run={current} />
      {current.status === 'active' && !current.unverifiedEvents && <Trading run={current} blocked={!!error} />}
      <AppButton label={current.status === 'active' ? 'Archive and reset' : 'Archive and try again'} variant="secondary" disabled={!!error} onPress={() => setReset(current.id)} />
      <ConfirmationDialog title="Archive this challenge?" visible={!!reset} onClose={() => setReset('')} onConfirm={archive}
        detail="This run ends here. Its report and open positions are frozen at the last verified mark. A new run has its own rules and funds. Your normal wallet and learning progress stay unchanged." />
    </> : <Setup blocked={!!error} />}
    {!!issue && <ErrorState message={issue} />}
    {!!archives.length && <ReferenceCard>
      <Label size={17} bold>Archived reports</Label>
      {archives.slice(0, more).map((id, index) => <AppButton key={id} variant="secondary" disabled={loading || archiving}
        label={'Run ' + (archives.length - index) + ' · ' + utc(Number(id.split('-')[1])).slice(0, 16) + ' UTC'} onPress={() => void lookup(id)} />)}
      {archives.length > more && <AppButton label="Older runs" variant="ghost" onPress={() => setMore(more + 5)} />}
    </ReferenceCard>}
    <Label muted size={12}>PipWise example rules. Virtual practice only. No firm affiliation, deposits, entry charges, rewards, payouts, prizes or broker routing. Reports stay on this device for this learner.</Label>
    <Sheet visible={!!report} title={challengeTitle} onClose={() => setReport(null)}>{report && <RunSummary run={report} archived />}</Sheet>
  </PracticeScreen>;
}

function Setup({ blocked }: { blocked: boolean }) {
  const { store } = useVirtualChallenge();
  const [start, setStart] = useState(exampleRules.start);
  const [daily, setDaily] = useState(String(exampleRules.daily));
  const [maximum, setMaximum] = useState(String(exampleRules.maximum));
  const [target, setTarget] = useState(String(exampleRules.target));
  const [problem, setProblem] = useState('');
  const [editing, edit] = useState(false);
  const rules: ChallengeRules = { start, daily: practiceNumber(daily), maximum: practiceNumber(maximum), target: practiceNumber(target) };
  const valid = validRules(rules);
  const levels = challengeLevels(rules, start);
  const begin = () => {
    try { void store.start(rules, currentQuote()); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Try starting the challenge again.'); }
  };
  return <>
    <ReferenceCard>
      <Label muted bold size={12}>PIPWISE EXAMPLE · SIMULATED PRICES</Label>
      <Label bold size={24}>Can you stay within both limits?</Label>
      <Label>Choose a separate virtual starting balance.</Label>
      <Row style={wrap}>{challengeBalances.map(value => <Chip key={value} selected={start === value} label={'$' + value.toLocaleString('en-US')} onPress={() => setStart(value)} />)}</Row>
      <AppButton label={editing ? 'Hide rule editor' : 'Edit example rules'} variant="secondary" compact onPress={() => edit(!editing)} />
      {editing && <>
        <AppInput label="Net profit target (%)" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
        <AppInput label="Daily loss limit (%)" value={daily} onChangeText={setDaily} keyboardType="decimal-pad" />
        <AppInput label="Static maximum loss (%)" value={maximum} onChangeText={setMaximum} keyboardType="decimal-pad" />
      </>}
      {valid ? <>
        <Label bold size={18}>Reach {money(levels.target)} after fees</Label>
        <Label>Make {rules.target}% net and close all positions. Open gains alone cannot pass.</Label>
        <Label>Each UTC day allows {money(start - levels.daily)} of loss ({rules.daily}% of the original balance). Day one’s floor is {money(levels.daily)}.</Label>
        <Label>The overall floor stays at {money(levels.overall)}, a maximum loss of {rules.maximum}%.</Label>
      </> : <ErrorState message="Enter 0.01 to 100 for each percentage, with up to two decimal places." />}
      <Label>Touching either floor ends the run. Open gains, losses and charged fees count immediately. The daily floor resets at 00:00 UTC using the last verified equity. Rules lock when you start.</Label>
      <Label muted size={12}>Open positions keep simulated prices moving across tabs while the app is active. Pausing the market or leaving the app stops updates. No missing prices are invented.</Label>
      {!!problem && <ErrorState message={problem} />}
      <PracticeAction label="Start virtual challenge" onPress={begin} disabled={!valid || blocked} />
    </ReferenceCard>
  </>;
}

function Meter({ title, fraction, detail, amount }: { title: string; fraction: number; detail: string; amount: string }) {
  const percent = Math.min(100, Math.max(0, fraction * 100));
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={title + '. ' + detail} accessibilityValue={{ min: 0, max: 100, now: percent, text: amount }} style={{ gap: 6 }}>
    <Label bold>{title} · {amount}</Label>
    <View style={{ height: 9, borderRadius: 8, overflow: 'hidden', backgroundColor: c.line }}>
      <View style={{ height: 9, width: (percent + '%') as `${number}%`, backgroundColor: fraction > 0 ? '#415C81' : '#B83A33' }} />
    </View>
    <Label size={12} muted>{detail}</Label>
  </View>;
}

function RunSummary({ run, archived = false }: { run: ChallengeRun; archived?: boolean }) {
  const am = useWorkspace().language === 'am';
  const { wallet, latest, rules, days, breach, lastGap } = run;
  const day = days[days.length - 1];
  const levels = challengeLevels(rules, day.start);
  const { balance, unrealized } = summary(wallet, latest.prices);
  const daily = breach?.daily != null ? 0 : latest.equity - levels.daily;
  const overall = breach?.overall != null ? 0 : latest.equity - levels.overall;
  const remaining = run.status === 'passed' ? 0 : Math.max(0, levels.target - balance);
  const result = run.status === 'passed' ? 'Passed' : run.status === 'failed' ? 'Failed' : archived ? 'Archived during practice' : run.suspended ? 'Suspended' : 'Active';
  const report = archived || run.status !== 'active';
  const [show, setShow] = useState(false);
  const [more, setMore] = useState(5);
  return <>
    <ReferenceCard style={{ backgroundColor: c.charcoal }}>
      <Label color={breach ? '#FFAAA6' : '#85E6BC'} bold>{result} · {money(rules.start)} start</Label>
      <Label color="white" size={25} bold>{run.suspended ? 'Price unavailable' : money(latest.equity) + ' equity'}</Label>
      {!!run.suspended && <Label color="#D4DDEC" size={12}>Last verified equity {money(latest.equity)} · {utc(latest.at)}</Label>}
      <Label color="white">Balance {money(balance)} · Available {money(wallet.cash)}</Label>
      <Label color="white">Open P&amp;L {money(run.suspended ? null : unrealized)} · Fees paid {money(challengeFees(wallet))}</Label>
      <Label color="#D4DDEC" size={12}>Started {utc(run.created)} · {wallet.history.length} closed · {wallet.positions.length} open</Label>
      {report && <Label color="#D4DDEC" size={12}>Last evaluation {utc(latest.at)} · Net equity change {money(latest.equity - rules.start)}</Label>}
    </ReferenceCard>
    {!!run.suspended && <ErrorState message={run.suspended + ' Checks and orders are suspended.'} />}
    {breach && <ReferenceCard>
      <Label bold size={18}>Why did I fail?</Label>
      <Label>At {utc(breach.at)} equity was {'$' + breach.equity}.</Label>
      {breach.daily !== null && <Label>Daily floor reached · {'$' + breach.daily}</Label>}
      {breach.overall !== null && <Label>Overall floor reached · {'$' + breach.overall}</Label>}
      <Label>The first breach ends the run. Later price changes cannot erase it. Open positions are frozen at the breach mark.</Label>
    </ReferenceCard>}
    {run.status === 'passed' && <ReferenceCard><Label bold>All positions closed above or at the net target, with no prior breach.</Label></ReferenceCard>}
    <ReferenceCard>
      <Label bold>{run.suspended ? 'Last verified limits' : 'Your limits'} · {utc(day.day).slice(0,10)} UTC</Label>
      <Meter title="Daily cushion" amount={daily <= 0 ? 'Floor reached' : money(daily) + ' left'} detail={'Stay above ' + money(levels.daily) + ' · ' + rules.daily + '% of initial funds below day start ' + money(day.start)}
        fraction={daily / (day.start - levels.daily)} />
      <Meter title="Overall cushion" amount={overall <= 0 ? 'Floor reached' : money(overall) + ' left'} detail={'Stay above ' + money(levels.overall) + ' · Static ' + rules.maximum + '% maximum loss'} fraction={overall / (rules.start - levels.overall)} />
      <Meter title="Net target" amount={money(remaining) + ' to go'} detail={'Reach ' + money(levels.target) + ' · ' + rules.target + '% net and no open positions'} fraction={(balance - rules.start) / (levels.target - rules.start)} />
      <Label muted size={12}>Touch either floor and the run ends. Open P&amp;L and paid fees count. The daily limit resets at 00:00 UTC from the last verified equity.</Label>
      {lastGap && <Label size={12}>{run.gaps} unobserved intervals. Latest from {utc(lastGap.from)} to {utc(lastGap.to)}. No fills or highs and lows were inferred.</Label>}
      <AppButton label={show ? 'Hide ledger' : 'Show ledger and day records'} compact variant="secondary" onPress={() => setShow(!show)} />
      {show && <>
        <Label muted size={12}>Account {run.id}</Label>
        {days.slice(-more).reverse().map(d => <Label key={d.day} size={12}>{utc(d.day).slice(0,10)} UTC · Start {money(d.start)} · Last {money(d.last.equity)}{d.skipped ? ' · ' + d.skipped + ' intervening days without observations' : ''}</Label>)}
        <Label bold>{am ? 'የተመዘገቡ ግብይቶች' : 'Recorded fills'}</Label>
        {![...wallet.positions, ...wallet.history].length && <Label>{am ? 'እስካሁን ትዕዛዝ የለም።' : 'No orders yet.'}</Label>}
        {[...wallet.positions, ...wallet.history].slice(0,more).map(p => <Label size={12} key={p.id}>{side(p.direction, am)} {p.symbol} · {positionSize(p, am)} · {am ? 'መክፈቻ' : 'Entry'} {p.entry} · {am ? 'ክፍያ' : 'Fee'} {money(p.fee)} · {p.closed ? (am ? 'መዝጊያ ' : 'Exit ') + p.exit + (am ? ' · ክፍያ ' : ' · Fee ') + money(p.exitFee!) + (am ? ' · የተጣራ ' : ' · Net ') + money(p.pnl!) : am ? 'ክፍት' : 'Open'}</Label>)}
        {Math.max(days.length, wallet.positions.length + wallet.history.length) > more && <AppButton label="Show older records" variant="ghost" onPress={() => setMore(more + 5)} />}
      </>}
    </ReferenceCard>
  </>;
}

function Trading({ run, blocked }: { run: ChallengeRun; blocked: boolean }) {
  const { store } = useVirtualChallenge();
  const { paused, setPaused, ready, quotes } = useDemoMarket({ active: true });
  const [clock, setClock] = useState(Date.now);
  const [problem, setProblem] = useState('');
  const [symbol, setSymbol] = useState(assets[0].symbol);
  const am = useWorkspace().language === 'am';
  const [direction, setSide] = useState<Direction>();
  const [size, setSize] = useState(contractFor(symbol).minLots.toFixed(2));
  const [review, showReview] = useState<{ kind: 'open'; direction: Direction; quantity: number; sequence: number; price: number; required: number; fee: number } | { kind: 'close'; sequence: number; position: Position; price: number } | null>(null);
  const approval = useRef<typeof review>(null);
  const setReview = useCallback((next: typeof review) => {
    approval.current = next;
    showReview(next);
  }, []);
  const asset = assets.find(a => a.symbol === symbol)!;
  const { quantity } = readLots(symbol, size);
  const preview = fixedPreview({ ...asset, price: quotes[symbol] }, direction, quantity, run.wallet.cash, am);
  const missingMark = run.wallet.positions.some(p => !Number.isFinite(quotes[p.symbol]) || quotes[p.symbol] <= 0);
  const disabled = !ready || paused || blocked || !!run.suspended || missingMark;
  const cannotConfirm = disabled || review?.sequence !== run.sequence || (review?.kind === 'open' && (!preview || 'error' in preview));
  useFocusEffect(useCallback(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => { clearInterval(timer); setReview(null); };
  }, [setReview]));
  const prepare = () => {
    if (!direction || !preview || 'error' in preview || disabled) return;
    setReview({ kind: 'open', direction, quantity, sequence: run.sequence, price: quotes[symbol], required: preview.required, fee: preview.fee });
    setProblem('');
  };
  const confirm = () => {
    if (!review || approval.current !== review || cannotConfirm) return;
    setReview(null);
    try {
      const common = { account: run.id, sequence: review.sequence };
      void store.trade(currentQuote(), review.kind === 'open' ? { ...common, kind: 'open', symbol, direction: review.direction, quantity: review.quantity } : { ...common, kind: 'close', id: review.position.id });
      setProblem('');
    } catch (e) { setProblem(e instanceof Error ? e.message : 'Could not apply the order.'); }
  };
  return <>
    <ReferenceCard>
      <Label bold>{am ? 'የልምምድ ሰዓት' : 'Session clock'} · {utc(clock).slice(11,19)} UTC</Label>
      <Label size={13}>{am ? (paused ? 'የልምምድ ዋጋ ቆሟል። ትዕዛዝ አይፈጸምም።' : 'ክፍት ግብይት ካለ ዋጋው በሌሎች ትሮችም ላይ ይቀየራል። መተግበሪያው ከጀርባ ሲሆን ይቆማል። ማቆም ዋናውንም ግብይት ያቆማል።') : paused ? 'Simulated quotes paused. Fills are disabled.' : 'Simulated quotes · Open positions keep prices moving across tabs. Backgrounding stops prices. Pausing also affects Trade.'}</Label>
      <AppButton compact variant="secondary" label={am ? (paused ? 'የልምምድ ገበያውን አስቀጥል' : 'የልምምድ ገበያውን አቁም') : paused ? 'Resume simulated market' : 'Pause simulated market'} onPress={() => setPaused(!paused)} />
    </ReferenceCard>
    {!!problem && <ErrorState message={problem} />}
    {missingMark && <ErrorState message={am ? 'የሁሉም ክፍት ግብይቶች ወቅታዊ ዋጋ ያስፈልጋል።' : 'Current prices are required for all open positions.'} />}
    {!!run.wallet.positions.length && <ReferenceCard>
      <Label bold size={17}>{am ? 'ክፍት ግብይቶች' : 'Open positions'}</Label>
      {run.wallet.positions.map(p => <View key={p.id} style={{ gap: 7 }}>
        <Label bold>{side(p.direction, am)} · {p.symbol} · {positionSize(p, am)} · {am ? 'መክፈቻ' : 'Entry'} {p.entry}</Label>
        <Label>{am ? 'ክፍት ትርፍና ኪሳራ' : 'Open P&L'} {money(run.suspended ? null : pnl(p, quotes[p.symbol]))}</Label>
        <AppButton label={(am ? 'መዝጊያውን ይመርምሩ · ' : 'Review close · ') + p.symbol} variant="secondary" disabled={disabled} onPress={() => setReview({ kind: 'close', sequence: run.sequence, position: p, price: quotes[p.symbol] })} />
      </View>)}
    </ReferenceCard>}
    <ReferenceCard>
      <Label bold size={18}>{am ? 'የውድድር ትዕዛዝ' : 'Challenge order'}</Label>
      <Row style={wrap}>{assets.map(a => <Chip key={a.symbol} label={a.symbol} selected={symbol === a.symbol} onPress={() => {
        setReview(null); setProblem(''); setSymbol(a.symbol); setSide(undefined); setSize(contractFor(a.symbol).minLots.toFixed(2));
      }} />)}</Row>
      <Label bold>{symbol} · {quotes[symbol]?.toFixed(asset.precision) ?? (am ? 'ዋጋ አልተገኘም' : 'Price unavailable')}</Label>
      <Row style={wrap}>{(['buy','sell'] as const).map(item => <Chip key={item} label={side(item, am)} selected={direction === item} onPress={() => { setReview(null); setSide(item); }} />)}</Row>
      <LotControls symbol={symbol} am={am} value={size} onChange={value => { setReview(null); setProblem(''); setSize(value); }} />
      <LockedLeverage symbol={symbol} am={am} quantity={quantity} preview={preview} />
      <Label muted size={12}>{am ? 'የተለየ የልምምድ ሂሳብ። ለመክፈትና ለመዝጋት ከሙሉ የዶላር ዋጋው 0.02% ይከፈላል። ራስዎ ይዝጉት።' : 'Separate virtual wallet. Each side costs 0.02% of USD notional. Close manually.'}</Label>
      <PracticeAction label={am ? 'የልምምድ ትዕዛዙን ይመርምሩ' : 'Review virtual order'} disabled={disabled || !preview || 'error' in preview} onPress={prepare} />
    </ReferenceCard>
    <Sheet visible={!!review} title={am ? 'የልምምድ ውድድር' : challengeTitle} closeLabel={am ? 'ዝጋ' : undefined} onClose={() => setReview(null)}>
      {review && <>
        {review.kind === 'open' ? <>
          <Label bold>{side(review.direction, am)} {symbol} · {positionSize({ symbol, quantity: review.quantity }, am)} · {am ? 'የዋጋ ግምት' : 'Estimated price'} {review.price}</Label>
          <Label>{am ? 'የሚያስፈልግ ገንዘብ' : 'Estimated cash required'} {money(review.required)} · {am ? 'የተካተተ የመክፈቻ ክፍያ' : 'Includes entry fee'} {money(review.fee)} · {am ? 'የመዝጊያ ክፍያ' : 'Closing fee'} 0.02%</Label>
        </> : <>
          <Label bold>{am ? 'ዝጋ' : 'Close'} {review.position.symbol} · {positionSize(review.position, am)} · {am ? 'የዋጋ ግምት' : 'Estimated price'} {review.price}</Label>
          <Label>{am ? 'ከሁለቱ ክፍያዎች በኋላ የሚገመት ውጤት' : 'Estimated net after both fees'} {money(exitBreakdown(review.position, review.price).net)}</Label>
        </>}
        <Label>{am ? 'እስኪያረጋግጡ ዋጋው ሊቀየር ይችላል። ገደቦቹና ሂሳቡ በወቅታዊ ዋጋ እንደገና ይረጋገጣሉ።' : 'The price can change before confirmation. Limits and cash are rechecked using one current quote.'}</Label>
        {review.kind === 'open' && preview && 'error' in preview && <ErrorState message={preview.error} />}
        <PracticeAction label={am ? (review.kind === 'open' ? 'የልምምድ ትዕዛዙን ያረጋግጡ' : 'መዝጋቱን ያረጋግጡ') : review.kind === 'open' ? 'Confirm virtual order' : 'Confirm virtual close'} disabled={cannotConfirm} onPress={confirm} />
        <AppButton label={am ? 'ይቅር' : 'Cancel'} variant="ghost" onPress={() => setReview(null)} />
      </>}
    </Sheet>
  </>;
}
