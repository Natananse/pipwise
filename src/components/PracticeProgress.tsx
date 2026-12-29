import { router } from 'expo-router';
import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { supportsSeasonAds } from '../ads/seasonAd';
import { useLearnerRecord } from '../lib/learnerRecords';
import { beginDaily, dailyStatus, emptyPractice, validPractice } from '../lib/practiceLog';
import { earnedProgress, learningReport } from '../lib/learningEvents';
import { learningLabel } from '../lib/learningLabels';
import { dayXP, learningAction, learningGoals, lessonXP, targetDays, weeklyGoal } from '../lib/learningPlan';
import { courseTotals } from '../lib/progressSummary';
import { usePracticeDay } from '../lib/usePracticeDay';
import { useWorkspace } from '../lib/workspace';
import { useLessonProgress } from '../lib/lessonProgress';
import { getSeasonGate, lessonSeasons } from '../lib/lessonAttempts';
import { exercises } from '../lib/lessonExercises';
import { lessons } from '../lib/lessons';
import { CourseCertificate } from './CourseCertificate';
import { AppButton, ErrorState, Icon, Label, LoadingState, Row, Sheet } from './design';
import { ReferenceCard } from './reference';

export function PracticeProgress() {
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
  const action = learningAction(plan, { completed, course: course.value, practice: practice.value, history: wallet.history, preferences, am, seasonAds: supportsSeasonAds, now });
  const { today, unfinished } = dailyStatus(practice.value, now);
  const report = learningReport(practice.value, am);
  const complete = totals.lessons === lessons.length;
  const challenge = plan.done === targetDays;
  const title = am ? 'የ30 ቀናት ፈተና' : '30-day challenge';
  const goalMet = plan.active >= weeklyGoal;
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
  const locked = supportsSeasonAds && suggestion && getSeasonGate(course.value, suggestion.lesson, completed);
  const lesson = 'number' in action ? lessons[action.number - 1] : null;
  const dailyButton = <AppButton label={dailyLabel + (am ? ' · በእንግሊዝኛ' : '')} variant="secondary" icon="calendar-outline" onPress={daily} />;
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
        <Label color="white" bold size={19}>{title}</Label>
        <View style={{ borderRadius: 16, backgroundColor: '#C8F169', paddingHorizontal: 12, paddingVertical: 4 }}>
          <Label color="#202622" bold size={14}>{plan.xp} XP</Label>
        </View>
      </Row>
      <View style={{ gap: 8 }}>
        <Row style={{ flexWrap: 'wrap' }}>
          <Label color="#C8F169" bold size={15}>{plan.done}/{targetDays} {am ? 'የትምህርት ቀናት' : 'learning days'}</Label>
          <Label color="white" size={13}>{challenge ? (am ? 'አጠናቀዋል!' : 'Challenge complete!') : plan.today
            ? (am ? 'ዛሬን አጠናቀዋል' : 'Done for today') : (am ? 'ቀን ' : 'Day ') + (plan.done + 1)}</Label>
        </Row>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={title} accessibilityValue={{ min: 0, max: targetDays, now: plan.done }}
          style={{ flexDirection: 'row', gap: 2 }}>
          {Array.from({ length: targetDays }, (_, index) => <View key={index} style={{
            flex: 1, height: 9, borderRadius: 2, marginLeft: index && index % 5 === 0 ? 3 : 0,
            backgroundColor: index < plan.done ? '#C8F169' : '#526257',
          }} />)}
        </View>
      </View>
      <Label color="#D3DFD4" size={13}>{am
        ? 'የትምህርት ጥያቄ ይመልሱ፣ አዲስ እንቆቅልሽ ይሞክሩ ወይም ግብይትዎን ይገምግሙ። እያንዳንዱ የUTC ቀን አንዴ ይቆጠራል። ቢያቋርጡም እንደገና አይጀምሩም።'
        : 'Check a lesson answer, answer a new puzzle or reflect on a trade. Each UTC day counts once. Missed days never reset your progress.'}</Label>
      {lesson && <Label color="white" bold>{am ? exercises[lesson.id].titleAm : lesson.title}</Label>}
      {action.kind === 'lesson' && <AppButton label={(am ? 'ወደ ትምህርት ' : 'Continue to lesson ') + action.number} variant="secondary" icon="book-outline"
        onPress={() => router.push({ pathname: '/(tabs)/learn', params: { resumeLesson: String(action.number) } })} />}
      {action.kind === 'review' && <AppButton label={am ? 'ትምህርት ' + action.number + ' ይለማመዱ' : 'Practice lesson ' + action.number} variant="secondary" icon="school-outline" onPress={() => review(action.number)} />}
      {action.kind === 'journal' && <AppButton label={am ? 'የተዘጋ ግብይት ይገምግሙ' : 'Reflect on a closed trade'} variant="secondary" icon="journal-outline" onPress={journal} />}
      {action.kind === 'puzzle' && <AppButton label={(am ? 'ጥያቄ · ' : 'Try a puzzle · ') + learningLabel(action.topic, am)} variant="secondary" onPress={() => puzzle(action.code)} />}
      {action.kind === 'daily' && dailyButton}
      <View style={{ height: 1, backgroundColor: '#526257' }} />
      <Row style={{ flexWrap: 'wrap' }}>
        <Label color="white" bold size={17}>{am ? 'ያለፉት 7 ቀናት' : 'Last 7 days'} · {plan.active}/7</Label>
        <Label color="#C8F169" bold size={14}>{goalMet ? (am ? 'የሳምንቱን ግብ ደርሰዋል' : 'Weekly goal met') : (am ? 'የሳምንቱ ግብ · ' + weeklyGoal + ' ቀናት' : 'Weekly goal · ' + weeklyGoal + ' days')}</Label>
      </Row>
      <Row style={{ gap: 4, flexWrap: 'wrap' }}>
        {plan.week.map(({ day, active }, index) => <View key={day} accessible accessibilityLabel={day + ', ' + (active ? (am ? 'ተምረዋል' : 'Activity recorded') : (am ? 'ምንም አልተመዘገበም' : 'No activity recorded'))}
          style={{ flexGrow: 1, flexBasis: 28, alignItems: 'center', gap: 6 }}>
          <View style={{ width: 28, height: 28, justifyContent: 'center', alignItems: 'center', borderRadius: 14, backgroundColor: active ? '#C8F169' : '#374139', borderWidth: 1, borderColor: index === 6 ? '#C8F169' : 'transparent' }}>
            <Icon name={active ? 'checkmark' : 'remove'} color={active ? '#202622' : '#BFCBC1'} size={16} />
          </View>
          <Label color={index === 6 ? '#C8F169' : 'white'} size={12}>{day.slice(-2)}</Label>
        </View>)}
      </Row>
      <Label color="#D3DFD4" size={13}>{am
        ? 'ለእያንዳንዱ የትምህርት ቀን ' + dayXP + ' XP፣ ለተጠናቀቀ ትምህርት ' + lessonXP + ' XP። ነጥቦቹ በገንዘብ አይለወጡም።'
        : '+' + dayXP + ' XP per learning day and +' + lessonXP + ' XP per completed lesson. Points have no cash value.'}</Label>
      {action.kind !== 'daily' && dailyButton}
    </ReferenceCard>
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
          <Label size={22} bold>{count}</Label><Label muted size={13}>{title}</Label>
        </View>)}
      </View>
      {complete && !course.saving && !storageError && <CourseCertificate completed={completed} am={am} />}
      {!!wallet.history.length && <>
        <AppButton label={am ? 'የግብይት ሳምንቶችን ያወዳድሩ' : 'Compare trading weeks'} variant="secondary" icon="journal-outline" onPress={journal} />
        <Label muted size={12}>{am ? 'ለእያንዳንዱ ግብይት የመጨረሻው የተቀመጠ ግምገማ ብቻ ይቆጠራል። ካስተካከሉት ወይም ካጠፉት የትምህርት ቀናትና XP ሊለወጡ ይችላሉ።'
          : 'Each trade counts only its latest saved reflection. Edits and deletions can change your learning days and XP.'}</Label>
      </>}
      <View style={{ height: 1, backgroundColor: '#E1E6DE' }} />
      <Row style={{ flexWrap: 'wrap' }}>
        <Label bold size={17}>{am ? 'ስኬቶች' : 'Milestones'}</Label>
        <Label muted>{milestones.filter(([earned]) => earned).length}/{milestones.length}</Label>
      </Row>
      {milestones.map(([earned, title]) => <Row key={title}>
        <Icon name={earned ? 'checkmark-circle' : 'ellipse-outline'} color={earned ? '#18754D' : '#788376'} />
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
        {locked ? <AppButton label={am ? 'ጥያቄውን ይከልሱ · በእንግሊዝኛ' : 'Review this puzzle'} onPress={reviewPuzzle} />
          : <AppButton label={(am ? 'ትምህርት ' : 'Practice lesson ') + suggestion.lesson} onPress={() => review(suggestion.lesson)} />}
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
