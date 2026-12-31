import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { CourseSwitch, LessonActivity, LessonStatus } from '../components/LessonActivity';
import { AppButton, Label, Row } from '../components/design';
import { ReferenceCard, ReferenceScreen, useReferenceColors } from '../components/reference';
import { openAttempt } from '../lib/lessonAttempts';
import { courseLanguage, type CourseLanguage } from '../lib/lessonExercises';
import { useLessonProgress } from '../lib/lessonProgress';
import { lessons } from '../lib/lessons';
import { useWorkspace } from '../lib/workspace';

/** A URL can only open a non-credit practice attempt. Never update completed,
 * first-attempt accuracy, portfolio balances or any course attempt here.
 */
export default function MiniLesson() {
  const c = useReferenceColors();
  const { number, lang: requested } = useLocalSearchParams<{ number?: string; lang?: string }>();
  const { language } = useWorkspace();
  const [override, setOverride] = useState<CourseLanguage>();
  const lang = override ?? (requested === 'am' || requested === 'en' ? requested : courseLanguage(language));
  const am = lang === 'am';
  const lesson = typeof number === 'string' && /^[1-9]\d*$/.test(number) ? lessons[Number(number) - 1] : undefined;
  const store = useLessonProgress();
  const { ready, update } = store;
  useEffect(() => {
    if (ready && lesson) update(previous => openAttempt(previous, 'practice', lesson.id));
  }, [lesson, ready, update]);
  const leave = () => router.canGoBack() ? router.back() : router.replace('/(tabs)/learn');
  return <ReferenceScreen contentStyle={{ maxWidth: 640 }}>
    <Row style={{ flexWrap: 'wrap', flexDirection: language === 'ar' ? 'row-reverse' : 'row' }}>
      <AppButton compact variant="secondary" label={am ? 'ተመለስ' : 'Back'} onPress={leave} />
      <CourseSwitch language={lang} setLanguage={setOverride} />
    </Row>
    {!ready ? <LessonStatus language={lang} store={store} /> : lesson ? <ReferenceCard>
      <View style={{ gap: 5 }}>
        <Label bold size={13} color={c.blue}>{(am ? 'አጭር ልምምድ · ' : 'Quick practice · ') + number}</Label>
        <Label size={13} color={c.muted}>{am ? 'ይህ ልምምድ የትምህርት ሂደትዎንና የልምምድ ሂሳብዎን አይቀይርም።' : 'This exercise leaves your course progress and virtual wallet unchanged.'}</Label>
      </View>
      {store.value.practice[lesson.id] ? <LessonActivity lesson={lesson} mode="practice" review language={lang} finishLabel={am ? 'ጨርስ' : 'Done'} onFinish={leave} />
        : <LessonStatus language={lang} store={store} />}
    </ReferenceCard> : <Label>{am ? 'ይህ ልምምድ አልተገኘም።' : 'This exercise could not be found.'}</Label>}
  </ReferenceScreen>;
}
