import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { CourseLanguage } from '../lib/lessonExercises';
import type { Lesson } from '../lib/lessons';
import { readingsFoundations } from '../lib/readingsFoundations';
import { readingsPractice } from '../lib/readingsPractice';
import { Label } from './design';

const readings = { ...readingsFoundations, ...readingsPractice };

export function LessonReading({ lesson, language }: { lesson: Lesson; language: CourseLanguage }) {
  const [expanded, setExpanded] = useState(false);
  const am = language === 'am';
  const label = am ? expanded ? 'ተጨማሪ ንባቡን ይዝጉ' : 'ተጨማሪ ያንብቡ' : expanded ? 'Hide reading' : 'Read more';
  const paragraphs = am ? readings[lesson.id] : lesson.content;
  return <View style={{ gap: 10 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={label}
      onPress={() => setExpanded(previous => !previous)}
      style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: '#E2EFE4', borderRadius: 16 }}>
      <Label bold color="#285338" size={15}>{label}</Label>
    </Pressable>
    {expanded && paragraphs.map((text, index) => <Label key={index} size={15}>{text}</Label>)}
  </View>;
}
