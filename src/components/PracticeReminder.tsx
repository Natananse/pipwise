import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useLearnerRecord } from '../lib/learnerRecords';
import { beginDaily, dailyStatus, emptyPractice, validPractice } from '../lib/practiceLog';
import { usePracticeDay } from '../lib/usePracticeDay';
import { useWorkspace } from '../lib/workspace';
import { Icon, Label } from './design';

/** Opt-in, in-app only. Avoid notifying while another learner's data is loading. */
export function PracticeReminder() {
  const { language } = useWorkspace();
  const now = usePracticeDay();
  const { ready, value, error, update } = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  if (!ready || error) return null;
  const { today, unfinished } = dailyStatus(value, now);
  if (today?.first) return null;
  const am = language === 'am';
  const title = unfinished ? (am ? 'የዕለቱን ጥያቄ ይቀጥሉ' : 'Resume daily challenge')
    : (am ? 'የዕለቱን ጥያቄ ይሞክሩ' : 'Try daily challenge');
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => {
    update(old => beginDaily(old, new Date()));
    router.push({ pathname: '/(tabs)/analyse', params: { open: 'daily' } });
  }}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: '#EDF8D7', borderRadius: 16, opacity: pressed ? 0.7 : 1 })}>
    <Icon name="calendar-outline" />
    <View style={{ flex: 1 }}>
      <Label bold>{title}</Label>
      <Label size={12}>{am ? 'የዛሬ ማስታወሻ' : 'Daily practice reminder'}</Label>
    </View>
    <Icon name="chevron-forward" />
  </Pressable>;
}
