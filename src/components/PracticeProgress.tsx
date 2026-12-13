import React, { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { useLearnerRecord } from '../lib/learnerRecords';
import { dailyStatus, emptyPractice, validPractice } from '../lib/practiceLog';
import { earnedProgress, learningReport } from '../lib/learningEvents';
import { useWorkspace } from '../lib/workspace';
import { useLessonProgress } from '../lib/lessonProgress';
import { AppButton, ErrorState, Label, LoadingState, Row, Sheet } from './design';
import { ReferenceCard } from './reference';

export function PracticeProgress() {
  const { wallet } = useWorkspace();
  const { ready, value, error, retry } = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const course = useLessonProgress();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(tick);
  }, []);
  const [preview, setPreview] = useState(false);
  const [shareError, setShareError] = useState(false);
  if (!ready && !error) return <LoadingState />;
  if (error) return <ReferenceCard><ErrorState message={error} /><AppButton label="Retry progress" onPress={retry} /></ReferenceCard>;
  const stats = earnedProgress(value, wallet.history, course.value.days);
  const { today, unfinished } = dailyStatus(value, now);
  const report = learningReport(value);
  const first = Object.values(course.value.first);
  const share = async () => {
    if (!report) return;
    try {
      await Share.share({ message: report });
      setPreview(false);
    } catch { setShareError(true); }
  };
  return <>
    <ReferenceCard style={{ backgroundColor: '#202622', gap: 12 }}>
      <Label color="#C8F169" bold size={12}>CHALLENGES · ON THIS DEVICE</Label>
      <Label color="white" size={22} bold>{unfinished ? 'Continue your daily' : today?.first ? 'Today’s daily is complete' : 'Your daily is waiting'}</Label>
      <Row style={{ flexWrap: 'wrap' }}>{[
        [stats.days.length,'Learning days'],[stats.best,'Best run in days'],[stats.daily,'Dailies done'],
      ].map(([n,title]) => <View key={title}><Label bold size={25} color="white">{n}</Label><Label color="#C3D0C3" size={12}>{title}</Label></View>)}</Row>
      <Label color="white">{stats.completed ? `${stats.correct}/${stats.completed} first answers correct · ${(100*stats.correct/stats.completed).toFixed(0)}%` : 'Answer a puzzle to begin tracking practice.'}</Label>
      <Label color="#C3D0C3" size={12}>A puzzle, lesson check or journal reflection counts once per UTC day. A break keeps your total and personal best.</Label>
      <AppButton label="Open challenges" variant="secondary" onPress={() => router.push('/(tabs)/analyse')} />
    </ReferenceCard>
    <ReferenceCard>
      <Label bold size={19}>Your next step</Label>
      {stats.suggestion ? <>
        <Label>Your answer to {stats.suggestion.id} missed a point about {stats.suggestion.topic.toLowerCase()}. Try the related exercise without changing your course progress.</Label>
        <AppButton label={`Practice lesson ${stats.suggestion.lesson}`} onPress={() => router.push({ pathname: '/mini-lesson', params: { number: String(stats.suggestion!.lesson) } })} />
      </> : <>
        <Label>{stats.completed ? 'Use a replay to test a decision before you see the next candle.' : 'Learn how two small fees can change the sign of a trade.'}</Label>
        <AppButton label={stats.completed ? 'Try decision replay' : 'Try the fee puzzle'} onPress={() => router.push(stats.completed ? '/replay' : '/puzzle?code=PW21')} />
      </>}
      {course.ready && !!first.length && <Label>Course first attempts · {first.filter(Boolean).length}/{first.length} correct. Reflections are ungraded.</Label>}
      {!!stats.topics.length && <Label muted>Topics practiced · {stats.topics.join(', ')}</Label>}
      {!!stats.earned.length && <Label bold>Earned · {stats.earned.join(' · ')}</Label>}
      {report ? <AppButton label="Preview my learning report" icon="share-outline" variant="secondary" onPress={() => setPreview(true)} /> :
        <Label muted size={12}>Complete two puzzles with at least one correct first answer to compare your results privately.</Label>}
    </ReferenceCard>
    <Sheet visible={preview} title="Optional learning report" onClose={() => setPreview(false)}>
      <Label>Only the text below will go to the share sheet. It leaves out personal details, money and trades.</Label>
      <Label bold>{report}</Label>
      {shareError && <Label>Sharing is unavailable on this device.</Label>}
      <AppButton label="Open share sheet" onPress={share} />
    </Sheet>
  </>;
}
