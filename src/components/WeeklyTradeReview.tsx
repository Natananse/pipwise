import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { money } from '../lib/market';
import type { Position } from '../lib/simulator';
import { compareWeeks, type JournalFilter } from '../lib/tradeJournal';
import { AppButton, GlassCard, Label, Row } from './design';

const exercisesAm: Record<number, string> = {
  67: 'የሁለት ፒፕ ክፍያ ጥያቄ ይሞክሩ', 70: 'የተዘጋ ግብይት ውጤት ያስሉ', 72: 'የሽያጭ ውጤትን ወደ ዶላር ይቀይሩ',
  73: 'ግብይትን በራስዎ መዝጋት ይለማመዱ', 74: 'ዕቅድዎን ከመዝጊያ ውጤቱ ጋር ያነጻጽሩ', 75: 'ተከታታይ ግብይቶችን ይገምግሙ',
};
export function JournalExercise({ next, am }: { next: { label: string; number: number }; am: boolean }) {
  return <AppButton label={am ? exercisesAm[next.number] : next.label} compact icon="arrow-forward" onPress={() => next.number === 67
    ? router.push({ pathname: '/puzzle', params: { code: 'PW21' } })
    : router.push({ pathname: '/mini-lesson', params: { number: String(next.number) } })} />;
}

const change = (value: number | null) => value === null ? '—' : (value > 0 ? '+' : '') + money(value);
const percent = (value: number | null) => value === null ? '—' : value.toFixed(1) + '%';

function learningFocus({ current: w, focus }: ReturnType<typeof compareWeeks>, am: boolean) {
  switch (focus) {
    case 'Over limit': return am
      ? `ገደብ ከነበራቸው ${w.limits} ግብይቶች ${w.exceeded} ላይ ኪሳራው ከገደቡ በልጧል። ሁለቱንም ክፍያዎች በዕቅድዎ ውስጥ አካተዋል?`
      : `The net loss exceeded your recorded limit on ${w.exceeded} of ${w.limits} trades with a limit. Did your calculation include both fees?`;
    case 'Beyond stop': return am
      ? `የመውጫ ዋጋ ከነበራቸው ${w.stops} ግብይቶች ${w.beyondStops} ከገደቡ አልፈው ተዘግተዋል። ግብይቱን እርስዎ ነዎት የሚዘጉት።`
      : `${w.beyondStops} of ${w.stops} recorded exits with a stop ended beyond it. Compare the exit price with your reminder. Closing is manual.`;
    case 'Fees reversed gain': return am
      ? `ሙሉ መረጃ ካላቸው ${w.reconciled} ግብይቶች ${w.feeReversals} ላይ ክፍያዎች ትርፉን ወደ ኪሳራ ቀይረዋል። ከክፍያ በፊትና በኋላ ያለውን ያነጻጽሩ።`
      : `Fees turned a gain into a loss on ${w.feeReversals} of ${w.reconciled} complete records. Compare the price move with the two fees.`;
    case 'Changed plan': return am ? `ዕቅድዎን ${w.changed} ጊዜ ቀይረዋል። ውሳኔዎን ምን እንዳስቀየረዎት ይጻፉ።`
      : `You reported changing your plan on ${w.changed} trades. What information changed your decision?`;
    case 'No plan': return am ? `ለ${w.none} ግብይቶች ዕቅድ አልነበርዎትም። መውጫዎን እንዴት እንደወሰኑ ይጻፉ።`
      : `You reported no plan on ${w.none} trades. Write down how you chose an exit in one example.`;
    case 'Missing': return am ? `${w.missing} ግብይቶች ማስታወሻ የላቸውም። አንዱን ይምረጡና ከዕቅድዎ ጋር ያነጻጽሩ።`
      : `${w.missing} trades have no reflection yet. Pick one and compare its exit with your original plan.`;
    default: return am ? 'አንድ ግብይት ይምረጡ። መጠኑ ግማሽ ቢሆን ክፍያዎቹ እንዴት ይለወጡ ነበር?' : 'Pick one trade. What would happen to its costs at half the quantity?';
  }
}

export function WeeklyTradeReview({ history, am, now, onFocus }: {
  history: Position[]; am: boolean; now: number; onFocus: (filter: JournalFilter) => void;
}) {
  const report = useMemo(() => compareWeeks(history, now), [history, now]);
  const { current: week, previous, next, focus, netChange, averageChange, feesChange, winRateChange } = report;
  const [expanded, setExpanded] = useState(false);
  return <GlassCard style={{ padding: 16, gap: 12 }}>
    <Label bold size={20}>{am ? 'ሳምንታዊ ግምገማ' : 'Weekly review'}</Label>
    <Label muted size={13}>{am ? `ባለፉት 7 ቀናት የተዘጉ የልምምድ ግብይቶች · ${week.count}` : `Last 7 days · ${week.count} closed virtual trades`}</Label>
    {!week.count ? <>
      <Label>{am ? 'በዚህ ሳምንት የተዘጋ ግብይት የለም። የልምምድ ግብይት ሲዘጋ ውጤቱ እዚህ ይታያል።' : 'No trades closed in this period. Results appear after you close a practice trade.'}</Label>
      <AppButton label={am ? 'የመጀመሪያ ግብይት መመሪያ' : 'Guided first trade'} variant="secondary" onPress={() => router.push('/walkthrough')} />
    </> : <>
      <Row style={{ flexWrap: 'wrap', gap: 12 }}>
        {[
          [am ? 'የተጣራ ውጤት' : 'Net after fees', money(week.net)],
          [am ? 'በግብይት አማካይ' : 'Average net', money(week.average)],
          [am ? 'ጠቅላላ ክፍያ' : 'Total fees', money(week.fees)],
        ].map(([title, amount]) => <View key={title} style={{ gap: 4 }}><Label muted size={12}>{title}</Label><Label size={18} bold>{amount}</Label></View>)}
      </Row>
      {!!week.unknownFees && <Label muted>{am ? `${week.unknownFees} ግብይቶች ሙሉ የክፍያ መረጃ የላቸውም።` : `Fee total unavailable for ${week.unknownFees} incomplete records.`}</Label>}
      <Label>{am ? 'ትርፍ' : 'Wins'} {week.wins} ({percent(week.winRate)}) · {am ? 'ኪሳራ' : 'Losses'} {week.losses} ({percent(week.lossRate)}) · {am ? 'እኩል' : 'Flat'} {week.flat}</Label>
      <View style={{ backgroundColor: '#EDF5E7', borderRadius: 16, padding: 16, gap: 8 }}>
        <Label bold color="#225138">{am ? 'በዚህ ሳምንት የሚለማመዱት' : 'What to review'}</Label>
        <Label color="#202622">{learningFocus(report, am)}</Label>
        <AppButton compact variant="secondary" label={am ? 'ተዛማጅ ግብይቶችን አሳይ' : 'Review matching trades'} onPress={() => onFocus(focus)} />
      </View>
      <AppButton label={expanded ? (am ? 'ዝርዝሩን ደብቅ' : 'Hide weekly details') : (am ? 'ሳምንቶችንና ገበያዎችን አነጻጽር' : 'Compare weeks and markets')}
        compact variant="ghost" icon={expanded ? 'chevron-up' : 'chevron-down'} onPress={() => setExpanded(!expanded)} />
      {expanded && <>
        <Label bold>{am ? 'ከቀደሙት 7 ቀናት ጋር ሲነጻጸር' : 'Compared with the previous 7 days'}</Label>
        {previous.count ? <>
          <Label>{am ? 'ቀደም ሲል' : 'Previously'} · {previous.count} {am ? 'ግብይቶች' : 'trades'} · {money(previous.net)} {am ? 'የተጣራ' : 'net'} · {percent(previous.winRate)} {am ? 'ትርፍ' : 'wins'}</Label>
          <Label>{am ? 'የተጣራ ለውጥ' : 'Net change'} {change(netChange)} · {am ? 'የአማካይ ለውጥ' : 'Average change'} {change(averageChange)}</Label>
          <Label>{am ? 'የክፍያ ለውጥ' : 'Fee change'} {change(feesChange)} · {am ? 'ትርፋማ ግብይቶች' : 'Win rate'} {winRateChange !== null && winRateChange > 0 ? '+' : ''}{winRateChange?.toFixed(1)} {am ? 'የመቶኛ ነጥብ' : 'percentage points'}</Label>
        </> : <Label muted>{am ? 'በቀደሙት 7 ቀናት የተዘጋ ግብይት ስለሌለ ንጽጽር አይቻልም።' : 'No closed trades in the previous 7 days to compare.'}</Label>}
        <Label bold>{am ? 'በዚህ ሳምንት የተዘጉ ግብይቶች በገበያ' : 'Markets by closed trades this week'}</Label>
        <Label>{week.markets.map(m => m.symbol + ' × ' + m.count).join('  ·  ')}</Label>
        <Label bold>{am ? 'ክፍያና የኪሳራ ገደብ' : 'Fees and manual limits'}</Label>
        <Label>{am ? 'ክፍያ ትርፍን ወደ ኪሳራ የቀየረባቸው' : 'Fees reversed a gain'} · {week.reconciled ? week.feeReversals + '/' + week.reconciled : '—'}</Label>
        <Label>{am ? 'ከኪሳራ ገደብ በላይ' : 'Net loss above limit'} · {week.limits ? week.exceeded + '/' + week.limits : '—'}</Label>
        <Label>{am ? 'ከታቀደው ዋጋ አልፎ የተዘጋ' : 'Exit beyond manual stop'} · {week.stops ? week.beyondStops + '/' + week.stops : '—'}</Label>
        <Label muted size={12}>{am ? 'ለእያንዳንዱ ስሌት በቂ መረጃ ያላቸው ግብይቶች ብቻ ይቆጠራሉ።' : 'Each count uses only trades with the relevant records. One trade can appear in several counts.'}</Label>
        <Label bold>{am ? 'የእርስዎ ማስታወሻዎች' : 'What you reported'}</Label>
        <Label>{am ? 'ዕቅዱን የተከተሉበት' : 'Plan followed'} · {week.answered ? week.kept + '/' + week.answered + ' (' + percent(week.adherence) + ')' : '—'}</Label>
        <Label>{am ? 'የተቀየረ' : 'Changed plan'} {week.changed} · {am ? 'ዕቅድ የለም' : 'No plan'} {week.none}</Label>
        <Label muted>{am ? 'የተዘለለ' : 'Skipped'} {week.skipped} · {am ? 'ያልተመዘገበ' : 'Missing'} {week.missing}</Label>
        {next && <JournalExercise am={am} next={next} />}
      </>}
    </>}
  </GlassCard>;
}
