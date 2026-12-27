import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { PracticeProgress } from '../../components/PracticeProgress';
import { AppButton, Label } from '../../components/design';
import { ReferenceCard, ReferenceScreen } from '../../components/reference';
import { lessons } from '../../lib/lessons';
import { useWorkspace } from '../../lib/workspace';

export default function Top() {
  const { completed, wallet, language } = useWorkspace();
  const am = language === 'am';
  const lessonCount = lessons.filter(lesson => completed.includes(lesson.id)).length;
  const hasClosed = wallet.history.length > 0;
  return <ReferenceScreen reserveDock header={null} contentStyle={{ gap: 16, maxWidth: 760 }}>
    <Label bold size={26}>{am ? 'የልምምድ ሂደቴ' : 'Your progress'}</Label>
    <PracticeProgress />
    <ReferenceCard>
      <Label bold size={18}>{am ? 'የመማሪያ መንገድ' : 'Learning path'}</Label>
      <Label muted>{lessonCount === 0
        ? (am ? 'በመጀመሪያው ትምህርት ይጀምሩ። የመጀመሪያዎቹ 10 ትምህርቶች ነፃ ናቸው።' : 'Start with lesson 1. Your first 10 lessons are free.')
        : lessonCount === lessons.length
          ? (am ? 'ሁሉንም ትምህርቶች አጠናቀዋል። ርዕስ መርጠው ይከልሱ።' : 'All lessons complete. Pick a topic to review.')
          : (am ? 'ካቆሙበት ይቀጥሉ ወይም ያለፉ ስህተቶችን ይከልሱ።' : 'Resume your course or review earlier mistakes.')}</Label>
      <AppButton label={am ? 'ትምህርቶችን ይክፈቱ' : 'Open lessons'} variant="secondary" icon="book-outline" onPress={() => router.push('/(tabs)/learn')} />
      <View style={{ height: 1, backgroundColor: '#E1E6DE' }} />
      <Label bold size={18}>{am ? 'የግብይት ማስታወሻ' : 'Trading journal'}</Label>
      <Label muted>{hasClosed
        ? (am ? 'የዘጉትን ግብይት፣ ወጪና ውጤት ይመልከቱ።' : 'Review costs, results and notes on closed trades.')
        : (am ? 'የልምምድ ግብይት ሲዘጉ ውጤቱ እዚህ ይታያል።' : 'Close a virtual trade to see its result and record what you learned.')}</Label>
      <AppButton label={hasClosed ? (am ? 'ፖርትፎሊዮን ይመልከቱ' : 'Review portfolio') : (am ? 'ልምምድ ይጀምሩ' : 'Open practice')} variant="secondary" icon={hasClosed ? 'pie-chart-outline' : 'swap-horizontal-outline'} onPress={() => router.push(hasClosed ? { pathname: '/portfolio', params: { view: 'history' } } : '/(tabs)/practice')} />
    </ReferenceCard>
    <ReferenceCard>
      <Label bold size={18}>{am ? 'የልምምድ ፈተና' : 'Virtual challenge'}</Label>
      <Label muted>{am ? 'በተለየ የልምምድ ሂሳብ የኪሳራ ገደቦችን ማክበር ይለማመዱ። እውነተኛ ገንዘብ አይሰጥም።' : 'Practice staying within loss limits on a separate virtual balance. No real funding.'}</Label>
      <AppButton label={am ? 'ፈተናውን ይመልከቱ' : 'Explore virtual challenge'} variant="secondary" onPress={() => router.push('/virtual-challenge')} />
    </ReferenceCard>
    <Label muted size={12}>{am ? 'ሂደትዎ በዚህ መሣሪያ ላይ ይቀመጣል። የልምምድ ውጤት የእውነተኛ ግብይት ውጤትን አይተነብይም።' : 'Progress is saved on this device. Simulated results do not predict real trading outcomes.'}</Label>
  </ReferenceScreen>;
}
