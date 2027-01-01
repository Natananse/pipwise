import { router } from 'expo-router';
import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { useLearnerRecord } from '../lib/learnerRecords';
import { beginDaily, dailyStatus, emptyPractice, validPractice } from '../lib/practiceLog';
import { earnedProgress, learningReport } from '../lib/learningEvents';
import { learningLabel } from '../lib/learningLabels';
import { learningAction, learningGoals, targetDays } from '../lib/learningPlan';
import { courseTotals } from '../lib/progressSummary';
import { usePracticeDay } from '../lib/usePracticeDay';
import { useWorkspace } from '../lib/workspace';
import { useLessonProgress } from '../lib/lessonProgress';
import { lessonSeasons } from '../lib/lessonAttempts';
import { exercises } from '../lib/lessonExercises';
import { lessons } from '../lib/lessons';
import { CourseCertificate } from './CourseCertificate';
import { ActivityWeek, ChallengeAction, ChallengeCard, useProgressColors } from './LearningChallenge';
import { AppButton, ErrorState, Icon, Label, LoadingState, Row, Sheet } from './design';
import { ReferenceCard } from './reference';

export function PracticeProgress() {
  const { colors, accent } = useProgressColors();
  const { wallet, completed, language, completedReplay, preferences, storageError } = useWorkspace();
  const am = language === 'am';
  const practice = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const course = useLessonProgress();
  const now = usePracticeDay();
  const [preview, setPreview] = useState(false);
  const [shareError, setShareError] = useState(false);
  const failed = practice.error ? practice : course.error ? course : null;
  if (failed) return <ReferenceCard><ErrorState message={am ? 'የተቀመጠውን ሂደት ማንበብ አልተቻለም።' : failed.error} /><AppButton label={am ? 'እንደገና ይሞክሩ' : 'Retry progress'} onPress={failed.retry} /></ReferenceCard>;
  if (!practice.ready || !course.ready) return <LoadingState />;
  const stats = earnedProgress(practice.value, wallet.history, course.value.days);
  const totals = courseTotals(completed, wallet);
  const plan = learningGoals(stats.days, totals.lessons, now);
  const action = learningAction(plan, { completed, course: course.value, practice: practice.value, history: wallet.history, preferences, am, now });
  const { today, unfinished } = dailyStatus(practice.value, now);
  const report = learningReport(practice.value, am);
  const complete = totals.lessons === lessons.length;
  const challenge = plan.done === targetDays;
  const title = am ? 'የ30 ቀናት ፈተና' : '30-day challenge';
  const first = Object.values(course.value.first);
  const milestones = [
    [totals.lessons > 0, am ? 'የመጀመሪያ ትምህርት' : 'First lesson completed'],
    [totals.trades > 0, am ? 'የመጀመሪያ የልምምድ ግብይት' : 'First practice trade'],
    [totals.firstSeason, am ? 'የመጀመሪያውን ዙር ማጠናቀቅ' : 'Season 1 complete'],
    [stats.daily > 0, am ? 'የመጀመሪያው ዕለታዊ ጥያቄ' : 'First daily challenge'],
    [plan.best >= 7, am ? 'ለ7 ተከታታይ ቀናት መማር' : '7 consecutive learning days'],
    [totals.trades >= 10, am ? '10 የልምምድ ግብይቶች' : '10 practice trades'],
    [completedReplay === true, am ? 'የገበያ ድጋሚ ትዕይንትን ማጠናቀቅ' : 'First replay completed'],
    [challenge, title],
    [complete, am ? 'ሁሉም የኮርሱ ትምህርቶች' : 'Every course lesson'],
  ] as const;
  const daily = () => {
    practice.update(old => beginDaily(old, new Date()));
    router.push({ pathname: '/(tabs)/analyse', params: { open: 'daily' } });
  };
  const dailyLabel = unfinished ? (am ? 'የዕለቱን ጥያቄ ይቀጥሉ' : 'Resume daily challenge') : today?.first ? (am ? 'የዕለቱን መልስ ይከልሱ' : 'Review daily challenge') : (am ? 'የዕለቱን ጥያቄ ይሞክሩ' : 'Try daily challenge');
  const journal = () => router.push({ pathname: '/portfolio', params: { section: 'journal' } });
  const review = (number: number) => router.push({ pathname: '/mini-lesson', params: { number: String(number), lang: am ? 'am' : 'en' } });
  const puzzle = (code: string) => router.push({ pathname: '/puzzle', params: { code } });
  const { suggestion, suggestionKey } = stats;
  const reviewPuzzle = () => {
    if (!suggestion || !suggestionKey) return;
    // The daily and standalone versions of a puzzle have separate answers.
    practice.update(old => old.active !== suggestionKey && old.attempts[suggestionKey]?.id === suggestion.id
      ? { ...old, active: suggestionKey } : old);
    router.push({ pathname: '/(tabs)/analyse', params: { open: suggestion.id } });
  };
  const lesson = 'number' in action ? lessons[action.number - 1] : null;
  const dailyTitle = dailyLabel + (am ? ' · በእንግሊዝኛ' : '');
  const share = async () => {
    if (!report) return;
    try {
      await Share.share({ message: report });
      setPreview(false);
    } catch { setShareError(true); }
  };
  return <>
    <ChallengeCard am={am} title={title} plan={plan} lessonTitle={lesson ? (am ? exercises[lesson.id].titleAm : lesson.title) : undefined}>
      {action.kind === 'lesson' && <ChallengeAction label={(am ? 'ወደ ትምህርት ' : 'Continue to lesson ') + action.number} icon="book-outline"
        onPress={() => router.push({ pathname: '/(tabs)/learn', params: { resumeLesson: String(action.number) } })} />}
      {action.kind === 'review' && <ChallengeAction label={am ? 'ትምህርት ' + action.number + ' ይለማመዱ' : 'Practice lesson ' + action.number} icon="school-outline" onPress={() => review(action.number)} />}
      {action.kind === 'journal' && <ChallengeAction label={am ? 'የተዘጋ ግብይት ይገምግሙ' : 'Reflect on a closed trade'} icon="journal-outline" onPress={journal} />}
      {action.kind === 'puzzle' && <ChallengeAction label={(am ? 'ጥያቄ · ' : 'Try a puzzle · ') + learningLabel(action.topic, am)} icon="extension-puzzle-outline" onPress={() => puzzle(action.code)} />}
      {action.kind === 'daily' && <ChallengeAction label={dailyTitle} icon="calendar-outline" onPress={daily} />}
    </ChallengeCard>
    <ActivityWeek am={am} plan={plan} records={[practice.value, course.value.days, wallet.history, now]}>
      {action.kind !== 'daily' && <AppButton label={dailyTitle} variant="secondary" compact icon="calendar-outline" onPress={daily} />}
    </ActivityWeek>
    <ReferenceCard style={{ gap: 12 }}>
      <Label bold size={18}>{am ? 'የትምህርት መዝገብ' : 'Learning record'}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {[
          [totals.lessons + '/' + lessons.length, am ? 'ትምህርቶች' : 'Lessons complete'],
          [totals.seasons + '/' + lessonSeasons.length, am ? 'የተጠናቀቁ ዙሮች' : 'Seasons complete'],
          [totals.trades, am ? 'የልምምድ ግብይቶች' : 'Practice trades'],
          [wallet.history.length, am ? 'የተዘጉ ግብይቶች' : 'Closed trades'],
          [plan.days, am ? 'የትምህርት ቀናት' : 'Learning days'],
          [plan.best, am ? 'ረጅሙ ተከታታይ ቀን' : 'Best streak in days'],
        ].map(([count, title]) => <View accessible key={title} style={{ flexBasis: '43%', flexGrow: 1 }}>
          <Label size={22} bold color={accent}>{count}</Label><Label muted size={13}>{title}</Label>
        </View>)}
      </View>
      {complete && !course.saving && !storageError && <CourseCertificate completed={completed} am={am} />}
      {!!wallet.history.length && <>
        <AppButton label={am ? 'የግብይት ሳምንቶችን ያወዳድሩ' : 'Compare trading weeks'} variant="secondary" icon="journal-outline" onPress={journal} />
        <Label muted size={12}>{am ? 'ለእያንዳንዱ ግብይት የመጨረሻው የተቀመጠ ግምገማ ብቻ ይቆጠራል። ካስተካከሉት ወይም ካጠፉት የትምህርት ቀናትና XP ሊለወጡ ይችላሉ።'
          : 'Each trade counts only its latest saved reflection. Edits and deletions can change your learning days and XP.'}</Label>
      </>}
      <View style={{ height: 1, backgroundColor: colors.border }} />
      <Row style={{ flexWrap: 'wrap' }}>
        <Label bold size={17}>{am ? 'ስኬቶች' : 'Milestones'}</Label>
        <Label bold color={accent}>{milestones.filter(([earned]) => earned).length}/{milestones.length}</Label>
      </Row>
      {milestones.map(([earned, title]) => <Row key={title}>
        <Icon name={earned ? 'checkmark-circle' : 'ellipse-outline'} color={earned ? accent : colors.sub} />
        <Label bold={earned} muted={!earned} size={13} style={{ flex: 1 }}>{earned ? (am ? 'ተጠናቋል · ' : 'Done · ') : ''}{title}</Label>
      </Row>)}
      {!!stats.earned.length && <Label bold>{am ? 'ተጨማሪ ስኬቶች' : 'Also earned'} · {stats.earned.map(text => learningLabel(text, am)).join(' · ')}</Label>}
    </ReferenceCard>
    <ReferenceCard>
      <Label bold size={18}>{am ? 'የጥያቄዎች ውጤት' : 'Practice results'}</Label>
      <Label>{stats.completed ? stats.correct + '/' + stats.completed + ' (' + Math.round(100 * stats.correct / stats.completed) + '%)' + (am ? ' በመጀመሪያ ሙከራ ትክክል' : ' puzzles correct on the first try') : (am ? 'ውጤትዎን ለማየት ጥያቄ ይመልሱ።' : 'Answer a puzzle to begin tracking practice.')}</Label>
      {!!stats.daily && <Label>{am ? 'የተጠናቀቁ ዕለታዊ ጥያቄዎች' : 'Daily challenges completed'} · {stats.daily}</Label>}
      {!!first.length && <Label>{am ? 'በመጀመሪያ ሙከራ የተመለሱ የትምህርት ጥያቄዎች' : 'Lessons correct on the first try'} · {first.filter(Boolean).length}/{first.length}</Label>}
      {!!stats.topics.length && <Label muted>{am ? 'የተለማመዱባቸው ርዕሶች' : 'Topics practiced'} · {stats.topics.map(text => learningLabel(text, am)).join(', ')}</Label>}
      {suggestion ? <>
        <Label>{am ? 'የተሳሳቱትን ጥያቄ እንደገና ይለማመዱ።' : 'Review the topic you missed'} · {suggestion.id} · {learningLabel(suggestion.topic, am)}</Label>
        <AppButton variant="secondary" label={am ? 'ጥያቄውን ይከልሱ · በእንግሊዝኛ' : 'Review this puzzle'} onPress={reviewPuzzle} />
        <AppButton label={(am ? 'ትምህርት ' : 'Practice lesson ') + suggestion.lesson} onPress={() => review(suggestion.lesson)} />
      </> : <AppButton label={stats.completed ? (am ? 'ድጋሚ ትዕይንት ይሞክሩ' : 'Try decision replay') : (am ? 'የክፍያ ጥያቄን ይሞክሩ' : 'Try the fee puzzle')} onPress={() => router.push(stats.completed ? '/replay' : '/puzzle?code=PW21')} />}
      <AppButton label={am ? 'ጥያቄዎችን ይክፈቱ' : 'Open challenges'} variant="secondary" onPress={() => router.push('/(tabs)/analyse')} />
      {report ? <AppButton label={am ? 'የትምህርት ሪፖርቴን ይመልከቱ' : 'Preview my learning report'} icon="share-outline" variant="secondary" onPress={() => { setShareError(false); setPreview(true); }} /> :
        <Label muted size={12}>{am ? 'ለሪፖርት ሁለት ጥያቄዎችን ይሙሉ። ቢያንስ አንዱን በመጀመሪያ ሙከራ በትክክል ይመልሱ።' : 'Complete two puzzles with at least one correct first answer to compare results privately.'}</Label>}
    </ReferenceCard>
    <Sheet visible={preview} title={am ? 'የትምህርት ሪፖርት' : 'Optional learning report'} closeLabel={am ? 'ዝጋ' : 'Close'} onClose={() => setPreview(false)}>
      <Label>{am ? 'ከታች ያለው ጽሑፍ ብቻ ይጋራል። የግል መረጃ፣ ገንዘብና ግብይት አይካተቱም።' : 'Only the text below goes to the share sheet. It leaves out personal details, money and trades.'}</Label>
      <Label bold>{report}</Label>
      {shareError && <Label>{am ? 'ማጋራት አልተቻለም።' : 'Sharing is unavailable on this device.'}</Label>}
      <AppButton label={am ? 'የማጋሪያ ምርጫዎች' : 'Open share sheet'} onPress={share} />
    </Sheet>
  </>;
}
