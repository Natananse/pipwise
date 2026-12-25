import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { CourseSwitch, LessonActivity, LessonStatus } from '../components/LessonActivity';
import { AppButton, Label, Row } from '../components/design';
import { ReferenceCard, ReferenceScreen } from '../components/reference';
import { supportsSeasonAds } from '../ads/seasonAd';
import { getSeasonGate, openAttempt } from '../lib/lessonAttempts';
import { courseLanguage, type CourseLanguage } from '../lib/lessonExercises';
import { useLessonProgress } from '../lib/lessonProgress';
import { lessons } from '../lib/lessons';
import { useWorkspace } from '../lib/workspace';

/** A URL can only open a non-credit practice attempt. Never update completed,
 * first-attempt accuracy, portfolio balances or any course attempt here.
 */
export default function MiniLesson() {
  const { number, lang: requested } = useLocalSearchParams<{ number?: string; lang?: string }>();
  const { language, completed } = useWorkspace();
  const [override, setOverride] = useState<CourseLanguage>();
  const lang = override ?? (requested === 'am' || requested === 'en' ? requested : courseLanguage(language));
  const am = lang === 'am';
  const lesson = typeof number === 'string' && /^[1-9]\d*$/.test(number) ? lessons[Number(number) - 1] : undefined;
  const store = useLessonProgress();
  const { ready, update } = store;
  const gate = supportsSeasonAds && lesson ? getSeasonGate(store.value, Number(number), completed) : null;
  const locked = !!gate;
  useEffect(() => {
    if (ready && lesson && !locked) update(previous => openAttempt(previous, 'practice', lesson.id));
  }, [lesson, ready, update, locked]);
  const leave = () => router.canGoBack() ? router.back() : router.replace('/(tabs)/learn');
  return <ReferenceScreen contentStyle={{ maxWidth: 640 }}>
    <Row style={{ flexWrap: 'wrap', flexDirection: language === 'ar' ? 'row-reverse' : 'row' }}>
      <AppButton compact variant="secondary" label={am ? 'ተመለስ' : 'Back'} onPress={leave} />
      <CourseSwitch language={lang} setLanguage={setOverride} />
    </Row>
    {!ready ? <LessonStatus language={lang} store={store} /> : gate ? <ReferenceCard>
      <Label bold size={18}>{am ? 'ዙር ' + gate.season + ' ገና አልተከፈተም' : 'Season ' + gate.season + ' is locked'}</Label>
      <Label>{gate.eligible
        ? gate.earned === 1
          ? am ? 'ይህን ዙር ለመክፈት በትምህርቶች ገጽ ላይ አንድ ተጨማሪ ማስታወቂያ ይመልከቱ።' : 'Open Learn to finish the last of two video ads.'
          : am ? 'በትምህርቶች ገጽ ላይ ሁለት የቪዲዮ ማስታወቂያዎችን በመመልከት ይህን ዙር ይክፈቱ።' : 'Open Learn to unlock this season with two video ads.'
        : am ? 'መጀመሪያ የቀደሙትን ትምህርቶች ያጠናቅቁ።' : 'Finish the earlier lessons before unlocking this season.'}</Label>
      <AppButton label={am ? 'ወደ ትምህርቶች ይሂዱ' : 'Go to Learn'} onPress={() => router.replace('/(tabs)/learn')} />
    </ReferenceCard> : lesson ? <ReferenceCard>
      <View style={{ gap: 5 }}>
        <Label bold size={13} color="#155B46">{(am ? 'አጭር ልምምድ · ' : 'Quick practice · ') + number}</Label>
        <Label size={13} color="#475A4F">{am ? 'ይህ ልምምድ የትምህርት ሂደትዎንና የልምምድ ሂሳብዎን አይቀይርም።' : 'This exercise leaves your course progress and virtual wallet unchanged.'}</Label>
      </View>
      {store.value.practice[lesson.id] ? <LessonActivity lesson={lesson} mode="practice" review language={lang} finishLabel={am ? 'ጨርስ' : 'Done'} onFinish={leave} />
        : <LessonStatus language={lang} store={store} />}
    </ReferenceCard> : <Label>{am ? 'ይህ ልምምድ አልተገኘም።' : 'This exercise could not be found.'}</Label>}
  </ReferenceScreen>;
}
