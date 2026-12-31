import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { exercises, courseLanguage, firstSessionNumbers } from '../lib/lessonExercises';
import { lessons } from '../lib/lessons';
import { useWorkspace } from '../lib/workspace';
import { Icon, Label } from './design';

/** Contextual practice is available independently of course progression. */
export function LessonTip({ number, beforeNavigate }: { number: number; beforeNavigate?: () => void }) {
  const { language } = useWorkspace();
  const [open, setOpen] = useState(false);
  if (!firstSessionNumbers.includes(number)) return null;
  const lesson = lessons[number - 1];
  const exercise = exercises[lesson.id];
  const lang = courseLanguage(language);
  const title = lang === 'am' ? exercise.titleAm : lesson.title;
  const practice = lang === 'am' ? 'ይለማመዱ' : 'Try the exercise';
  return <View style={{ borderRadius: 16, paddingHorizontal: 12, backgroundColor: '#EDF5E7' }}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => setOpen(x => !x)}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
      <Icon name="bulb-outline" color="#225138" /><Label bold color="#225138" style={{ flex: 1 }}>{title}</Label>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} color="#225138" />
    </Pressable>
    {open && <View>
      <Label size={14} color="#202622">{exercise.intro[lang]}</Label>
      <Pressable accessibilityRole="link" accessibilityLabel={practice + ' · ' + title} style={{ minHeight: 48, justifyContent: 'center' }}
        onPress={() => { beforeNavigate?.(); router.push({ pathname: '/mini-lesson', params: { number: String(number) } }); }}>
        <Label bold color="#225138" style={{ textDecorationLine: 'underline' }}>{practice}</Label>
      </Pressable>
    </View>}
  </View>;
}
