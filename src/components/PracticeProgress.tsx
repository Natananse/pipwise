import { router } from 'expo-router';
import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { useLearnerRecord } from '../lib/learnerRecords';
import { beginDaily, dailyStatus, emptyPractice, validPractice } from '../lib/practiceLog';
import { earnedProgress, learningReport } from '../lib/learningEvents';
import { courseTotals, recentPractice } from '../lib/progressSummary';
import { usePracticeDay } from '../lib/usePracticeDay';
import { useWorkspace } from '../lib/workspace';
import { useLessonProgress } from '../lib/lessonProgress';
import { lessonSeasons } from '../lib/lessonAttempts';
import { lessons } from '../lib/lessons';
import { AppButton, ErrorState, Icon, Label, LoadingState, Row, Sheet } from './design';
import { ReferenceCard } from './reference';

export function PracticeProgress() {
  const { wallet, completed, language, completedReplay } = useWorkspace();
  const am = language === 'am';
  const practice = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const course = useLessonProgress();
  const now = usePracticeDay();
  const [preview, setPreview] = useState(false);
  const [shareError, setShareError] = useState(false);
  const failed = practice.error ? practice : course.error ? course : null;
  if (failed) return <ReferenceCard><ErrorState message={failed.error} /><AppButton label={am ? 'እንደገና ይሞክሩ' : 'Retry progress'} onPress={failed.retry} /></ReferenceCard>;
  if (!practice.ready || !course.ready) return <LoadingState />;
  const stats = earnedProgress(practice.value, wallet.history, course.value.days);
  const week = recentPractice(stats.days, now);
  const totals = courseTotals(completed, wallet);
  const { today, unfinished } = dailyStatus(practice.value, now);
  const report = learningReport(practice.value);
  const first = Object.values(course.value.first);
  const milestones = [
    [totals.lessons > 0, am ? 'የመጀመሪያ ትምህርት' : 'First lesson completed'],
    [totals.trades > 0, am ? 'የመጀመሪያ የልምምድ ግብይት' : 'First practice trade'],
    [totals.firstSeason, am ? 'የመጀመሪያውን ዙር ማጠናቀቅ' : 'Season 1 complete'],
    [stats.best >= 7, am ? 'ለ7 ተከታታይ ቀናት መማር' : '7 consecutive learning days'],
    [totals.trades >= 10, am ? '10 የልምምድ ግብይቶች' : '10 practice trades'],
    [completedReplay === true, am ? 'የገበያ ድጋሚ ትዕይንትን ማጠናቀቅ' : 'First replay completed'],
  ] as const;
  const daily = () => {
    practice.update(old => beginDaily(old, new Date()));
    router.push({ pathname: '/(tabs)/analyse', params: { open: 'daily' } });
  };
  const share = async () => {
    if (!report) return;
    try {
      await Share.share({ message: report });
      setPreview(false);
    } catch { setShareError(true); }
  };
  return <>
    <ReferenceCard style={{ backgroundColor: '#202622', borderColor: '#202622', gap: 16 }}>
      <Row style={{ flexWrap: 'wrap' }}>
        <Label color="white" bold size={18}>{am ? 'ያለፉት 7 ቀናት' : 'Last 7 days'}</Label>
        <Label color="#C8F169" bold size={15}>{week.filter(day => day.active).length}/7 {am ? 'የተማሩባቸው ቀናት' : 'active days'}</Label>
      </Row>
      <Row style={{ gap: 4, flexWrap: 'wrap' }}>
        {week.map(({ day, active }, index) => <View key={day} accessible accessibilityLabel={day + ', ' + (active ? (am ? 'ተምረዋል' : 'Activity recorded') : (am ? 'ምንም አልተመዘገበም' : 'No activity recorded'))}
          style={{ flexGrow: 1, flexBasis: 28, alignItems: 'center', gap: 6 }}>
          <View style={{ width: 28, height: 28, justifyContent: 'center', alignItems: 'center', borderRadius: 14, backgroundColor: active ? '#C8F169' : '#374139', borderWidth: 1, borderColor: index === 6 ? '#C8F169' : 'transparent' }}>
            <Icon name={active ? 'checkmark' : 'remove'} color={active ? '#202622' : '#BFCBC1'} size={16} />
          </View>
          <Label color={index === 6 ? '#C8F169' : 'white'} size={12}>{day.slice(-2)}</Label>
        </View>)}
      </Row>
      <Label color="#D3DFD4" size={12}>{am ? 'በቀን አንድ የትምህርት ጥያቄ፣ እንቆቅልሽ ወይም የግብይት ማስታወሻ ይሙሉ። ቀናት በዩቲሲ ይቆጠራሉ።' : 'Answer a lesson question or puzzle, or reflect on a trade. Each UTC day counts once.'}</Label>
      <AppButton label={unfinished ? (am ? 'የዕለቱን ጥያቄ ይቀጥሉ' : 'Resume daily challenge') : today?.first ? (am ? 'የዕለቱን መልስ ይከልሱ' : 'Review daily challenge') : (am ? 'የዕለቱን ጥያቄ ይሞክሩ' : 'Try daily challenge')} variant="secondary" icon="calendar-outline" onPress={daily} />
    </ReferenceCard>
    <ReferenceCard style={{ gap: 12 }}>
      <Label bold size={18}>{am ? 'በዚህ መሣሪያ ላይ' : 'On this device'}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {[
          [totals.lessons + '/' + lessons.length, am ? 'ትምህርቶች' : 'Lessons complete'],
          [totals.seasons + '/' + lessonSeasons.length, am ? 'የተጠናቀቁ ዙሮች' : 'Seasons complete'],
          [totals.trades, am ? 'የልምምድ ግብይቶች' : 'Practice trades'],
          [wallet.history.length, am ? 'የተዘጉ ግብይቶች' : 'Closed trades'],
          [stats.days.length, am ? 'የትምህርት ቀናት' : 'Learning days'],
          [stats.best, am ? 'ረጅሙ ተከታታይ ቀን' : 'Best streak in days'],
        ].map(([count, title]) => <View accessible key={title} style={{ flexBasis: '43%', flexGrow: 1 }}>
          <Label size={22} bold>{count}</Label><Label muted size={13}>{title}</Label>
        </View>)}
      </View>
      <View style={{ height: 1, backgroundColor: '#E1E6DE' }} />
      <Row style={{ flexWrap: 'wrap' }}>
        <Label bold size={17}>{am ? 'ስኬቶች' : 'Milestones'}</Label>
        <Label muted>{milestones.filter(([earned]) => earned).length}/{milestones.length}</Label>
      </Row>
      {milestones.map(([earned, title]) => <Row key={title}>
        <Icon name={earned ? 'checkmark-circle' : 'ellipse-outline'} color={earned ? '#18754D' : '#788376'} />
        <Label bold={earned} muted={!earned} size={13} style={{ flex: 1 }}>{earned ? (am ? 'ተጠናቋል · ' : 'Done · ') : ''}{title}</Label>
      </Row>)}
      {!!stats.earned.length && <Label bold>{am ? 'ተጨማሪ ስኬቶች' : 'Also earned'} · {stats.earned.join(' · ')}</Label>}
    </ReferenceCard>
    <ReferenceCard>
      <Label bold size={18}>{am ? 'የጥያቄዎች ውጤት' : 'Practice results'}</Label>
      <Label>{stats.completed ? stats.correct + '/' + stats.completed + ' (' + Math.round(100 * stats.correct / stats.completed) + '%)' + (am ? ' በመጀመሪያ ሙከራ ትክክል' : ' puzzles correct on the first try') : (am ? 'ውጤትዎን ለማየት ጥያቄ ይመልሱ።' : 'Answer a puzzle to begin tracking practice.')}</Label>
      {!!stats.daily && <Label>{am ? 'የተጠናቀቁ ዕለታዊ ጥያቄዎች' : 'Daily challenges completed'} · {stats.daily}</Label>}
      {!!first.length && <Label>{am ? 'በመጀመሪያ ሙከራ የተመለሱ የትምህርት ጥያቄዎች' : 'Lessons correct on the first try'} · {first.filter(Boolean).length}/{first.length}</Label>}
      {!!stats.topics.length && <Label muted>{am ? 'የተለማመዱባቸው ርዕሶች' : 'Topics practiced'} · {stats.topics.join(', ')}</Label>}
      {stats.suggestion ? <>
        <Label>{am ? 'የተሳሳቱትን ጥያቄ እንደገና ይለማመዱ።' : 'Review the topic you missed'} · {stats.suggestion.id} · {stats.suggestion.topic}</Label>
        <AppButton label={(am ? 'ትምህርት ' : 'Practice lesson ') + stats.suggestion.lesson} onPress={() => router.push({ pathname: '/mini-lesson', params: { number: String(stats.suggestion!.lesson) } })} />
      </> : <AppButton label={stats.completed ? (am ? 'ድጋሚ ትዕይንት ይሞክሩ' : 'Try decision replay') : (am ? 'የክፍያ ጥያቄን ይሞክሩ' : 'Try the fee puzzle')} onPress={() => router.push(stats.completed ? '/replay' : '/puzzle?code=PW21')} />}
      <AppButton label={am ? 'ጥያቄዎችን ይክፈቱ' : 'Open challenges'} variant="secondary" onPress={() => router.push('/(tabs)/analyse')} />
      {report ? <AppButton label={am ? 'የትምህርት ሪፖርቴን ይመልከቱ' : 'Preview my learning report'} icon="share-outline" variant="secondary" onPress={() => { setShareError(false); setPreview(true); }} /> :
        <Label muted size={12}>{am ? 'ለሪፖርት ሁለት ጥያቄዎችን ይሙሉ። ቢያንስ አንዱን በመጀመሪያ ሙከራ በትክክል ይመልሱ።' : 'Complete two puzzles with at least one correct first answer to compare results privately.'}</Label>}
    </ReferenceCard>
    <Sheet visible={preview} title={am ? 'የትምህርት ሪፖርት' : 'Optional learning report'} onClose={() => setPreview(false)}>
      <Label>{am ? 'ከታች ያለው ጽሑፍ ብቻ ይጋራል። የግል መረጃ፣ ገንዘብና ግብይት አይካተቱም።' : 'Only the text below goes to the share sheet. It leaves out personal details, money and trades.'}</Label>
      <Label bold>{report}</Label>
      {shareError && <Label>{am ? 'ማጋራት አልተቻለም።' : 'Sharing is unavailable on this device.'}</Label>}
      <AppButton label={am ? 'የማጋሪያ ምርጫዎች' : 'Open share sheet'} onPress={share} />
    </Sheet>
  </>;
}
