import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton, Icon, IconButton, Label, LoadingState } from '../components/design';
import { ReferenceCard, ReferenceScreen, referenceColors as c } from '../components/reference';
import { useLearnerRecord } from '../lib/learnerRecords';
import { useLessonProgress } from '../lib/lessonProgress';
import { beginDaily, emptyPractice, validPractice } from '../lib/practiceLog';
import { annualComparison, formatPlanPrice, proPlans, proPreview, type ProPlan } from '../lib/proPlans';
import { usePracticeDay } from '../lib/usePracticeDay';
import { weeklyInsights } from '../lib/weeklyInsights';
import { useWorkspace } from '../lib/workspace';

const lime = '#A9C9FF';

export default function ProPreview() {
  const { language } = useWorkspace();
  const am = language === 'am';
  const [selected, select] = useState<ProPlan>('monthly');
  const back = () => router.canGoBack() ? router.back() : router.replace('/profile');
  const options = [
    { id: 'monthly', label: am ? 'በወር' : 'Monthly' },
    { id: 'yearly', label: am ? 'በዓመት' : 'Yearly' },
  ] as const;
  return <ReferenceScreen header={null} contentStyle={{ maxWidth: 640, gap: 16 }}>
    <View style={styles.row}>
      <IconButton label={am ? 'ተመለስ' : 'Back'} name="arrow-back" onPress={back} />
      <View accessibilityRole="header" style={{ flex: 1 }}><Label bold size={22}>PipWise Pro</Label></View>
      <View style={styles.badge}><Label bold size={12} color={c.ink}>{am ? 'ቅድመ እይታ' : 'Preview'}</Label></View>
    </View>
    {proPreview.billing === 'unavailable' && <Label size={14} color={c.ink}>
      {am ? 'ይህን ሳምንታዊ ግምገማ በነጻ ይሞክሩ። ለPro መመዝገብ አይቻልም። ክፍያ አይጠየቁም።'
        : 'Try the weekly review for free. Pro subscriptions are unavailable and you won’t be charged.'}
    </Label>}
    <WeeklyReview />
    <ReferenceCard style={{ gap: 12, padding: 16 }}>
      <View accessibilityRole="header"><Label bold size={19}>{am ? 'የታሰቡትን ዋጋዎች ያነጻጽሩ' : 'Compare proposed prices'}</Label></View>
      <Label size={13} color={c.muted}>{am ? 'እነዚህ ዋጋዎች ለማነጻጸር ብቻ ናቸው። ሁለቱም ምርጫዎች ተመሳሳይ የሳምንት ግምገማና የልምምድ ምክሮች ያካትታሉ።'
        : 'Reference prices only. Both plans would include the same weekly comparisons and suggested exercises.'}</Label>
      <View accessibilityRole="radiogroup" accessibilityLabel={am ? 'የዋጋ ንጽጽር' : 'Price comparison'} style={{ gap: 8 }}>
        {options.map(({ id, label }) => {
          const checked = selected === id;
          const price = formatPlanPrice(proPlans[id]);
          return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label + ', ' + price}
            accessibilityState={{ checked }} aria-checked={checked} onPress={() => select(id)}
            style={({ pressed }) => [styles.option, checked && styles.selected, { opacity: pressed ? 0.7 : 1 }]}>
            <Icon name={checked ? 'radio-button-on' : 'radio-button-off'} color={checked ? c.green : c.muted} size={22} />
            <View style={{ flex: 1, gap: 2 }}>
              <Label bold size={13} color={checked ? c.green : c.muted}>{label}</Label>
              <Label bold size={17} color={c.ink}>{price}</Label>
            </View>
          </Pressable>;
        })}
      </View>
      <View accessible accessibilityLiveRegion="polite" style={{ gap: 2 }}>
        <Label size={13} color={c.muted}>{selected === 'monthly'
          ? (am ? 'የ12 ወራት ጠቅላላ ዋጋ' : 'Total for 12 monthly payments')
          : (am ? 'ከ12 ወራት ክፍያ የሚቀነሰው መጠን' : 'Difference compared with 12 monthly payments')}</Label>
        <Label bold size={16}>{annualComparison(selected)}</Label>
      </View>
    </ReferenceCard>
    {proPreview.access.tier === 'free' && <View style={styles.free}>
      <Icon name="checkmark-circle" color={c.green} size={22} />
      <View style={{ flex: 1, gap: 4 }}>
        <Label bold>{am ? 'ነጻ መዳረሻዎ ይቀጥላል' : 'Your free access stays the same'}</Label>
        <Label size={13} color={c.muted}>{am ? 'የልምምድ ግብይቶችዎ፣ ትምህርቶችዎ እና ያገኟቸው ሽልማቶች አይለወጡም።'
          : 'You keep your practice trades, lessons and earned rewards. Choosing a price above only changes the comparison.'}</Label>
      </View>
    </View>}
    <AppButton label={am ? 'ወደ መገለጫ ይመለሱ' : 'Back to profile'} variant="secondary" onPress={() => router.dismissTo('/profile')} />
  </ReferenceScreen>;
}

function WeeklyReview() {
  const { wallet, language } = useWorkspace();
  const am = language === 'am';
  const practice = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const course = useLessonProgress();
  const now = usePracticeDay();
  const failed = practice.error ? practice : course.error ? course : null;
  if (failed) return <ReferenceCard>
    <View accessibilityRole="alert"><Label>{am ? 'ሳምንታዊ ግምገማዎን ማምጣት አልተቻለም።' : 'Couldn’t load your weekly review.'}</Label></View>
    <AppButton label={am ? 'እንደገና ይሞክሩ' : 'Retry review'} variant="secondary" onPress={failed.retry} />
  </ReferenceCard>;
  if (!practice.ready || !course.ready) return <LoadingState />;
  const { previous, current, reviewKey } = weeklyInsights(practice.value, course.value.days, wallet.history, now);
  const days = am ? 'የተማሩባቸው ቀናት' : 'active days';
  const periods = [
    { label: am ? 'ያለፉት 7 ቀናት' : 'Last 7 days', count: current.active, color: lime },
    { label: am ? 'ከዚያ በፊት ያሉት 7 ቀናት' : 'Previous 7 days', count: previous.active, color: '#AFC3E3' },
  ];
  const start = !current.answered && !previous.answered;
  const exercise = () => {
    if (!reviewKey && !start) { router.push('/replay'); return; }
    // Daily and standalone attempts may share a puzzle. Resume the exact one.
    practice.update(log => reviewKey && log.attempts[reviewKey]
      ? { ...log, active: reviewKey }
      : beginDaily(log, new Date()));
    router.push('/(tabs)/analyse');
  };
  return <ReferenceCard style={{ backgroundColor: c.charcoal, borderColor: c.charcoal, gap: 16, padding: 18 }}>
    <View accessibilityRole="header" style={styles.row}>
      <Icon name="stats-chart" color={lime} size={22} />
      <Label bold size={19} color="white" style={{ flex: 1 }}>{am ? 'ሳምንታዊ የልምምድ ግምገማ' : 'Weekly practice review'}</Label>
    </View>
    {periods.map(({ label, count, color }) => <View key={label} accessible accessibilityLabel={`${label}, ${count}/7 ${days}`} style={{ gap: 8 }}>
      <View style={styles.row}>
        <Label bold size={13} color="white" style={{ flex: 1 }}>{label}</Label>
        <Label bold size={13} color={color}>{count}/7 {days}</Label>
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {Array.from({ length: 7 }, (_, i) => <View key={i} style={{ height: 8, borderRadius: 4, flex: 1, backgroundColor: i < count ? color : '#233F69' }} />)}
      </View>
    </View>)}
    <Label size={12} color="#D4DDEC">{am ? 'በዚህ መሣሪያ ላይ የተመዘገቡ የትምህርትና የእንቆቅልሽ መልሶች ወይም የግብይት ግምገማዎች። በዩቲሲ አንድ ቀን አንድ ጊዜ ይቆጠራል።'
      : 'Lesson answers, puzzles and trade reflections saved on this device count once per UTC day.'}</Label>
    <View style={styles.metrics}>
      <View style={styles.metric}>
        <Label bold size={21} color="white">{current.answered ? `${current.correct}/${current.answered}` : '—'}</Label>
        <Label size={12} color="#D4DDEC">{am ? 'በመጀመሪያ ሙከራ ትክክል የሆኑ መልሶች · 7 ቀናት' : 'Puzzles right on first try · 7 days'}</Label>
      </View>
      <View style={styles.metric}>
        <Label bold size={21} color="white">{current.reviews}</Label>
        <Label size={12} color="#D4DDEC">{am ? 'የግብይት ግምገማዎች · 7 ቀናት' : 'Trade reflections · 7 days'}</Label>
      </View>
    </View>
    <Label size={14} color="white">{reviewKey
      ? (am ? 'ባለፉት 14 ቀናት የተሳሳቱትን ጥያቄ ይከልሱ። ቀጥለው ምን ይለውጣሉ?' : 'Revisit a puzzle you missed in the last 14 days. What would you change?')
      : start ? (am ? 'የዕለቱን ጥያቄ ይመልሱ። የመጀመሪያ ሙከራዎ ውጤት እዚህ ይታያል።' : 'Answer a daily challenge to see your first result here.')
        : (am ? 'በድጋሚ ትዕይንቱ ውሳኔዎን ይፈትሹ። ቀጣዩን ሻማ ከማየትዎ በፊት ምክንያትዎን ያስቡ።' : 'Try a decision replay. Explain your choice before you reveal the next candle.')}</Label>
    <AppButton variant="secondary" icon={reviewKey ? 'refresh' : 'arrow-forward'} label={reviewKey
      ? (am ? 'ጥያቄውን ይከልሱ' : 'Review the puzzle')
      : start ? (am ? 'የዕለቱን ጥያቄ ይሞክሩ' : 'Try daily challenge') : (am ? 'ድጋሚ ትዕይንት ይሞክሩ' : 'Try decision replay')}
      onPress={exercise} />
  </ReferenceCard>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  badge: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: lime },
  option: { minHeight: 72, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 16, borderColor: c.line },
  selected: { backgroundColor: '#EAF1FF', borderColor: c.green },
  free: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, borderTopColor: '#233F69', borderBottomColor: '#233F69', borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 12 },
  metric: { flexGrow: 1, flexBasis: 112, gap: 4 },
});
