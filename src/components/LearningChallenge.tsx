import React, { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { dayXP, type learningGoals, lessonXP, targetDays, weeklyGoal } from '../lib/learningPlan';
import { fonts, useTheme } from '../lib/theme';
import { weeklyActivity } from '../lib/weeklyInsights';
import { Icon, Label, Row, Sheet } from './design';
import { ReferenceCard } from './reference';

type Plan = ReturnType<typeof learningGoals>;
type CardProps = { plan: Plan; am: boolean; children: React.ReactNode };

export function useProgressColors() {
  const { colors } = useTheme();
  const dark = colors.bg === colors.darkBg;
  return { colors, dark, accent: dark ? '#72E8B5' : '#006B50' };
}

function ChallengeBackdrop() {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
    style={{ position: 'absolute', inset: 0 }}>
    <Svg width="100%" height="100%" viewBox="0 0 350 250" preserveAspectRatio="none" accessible={false}>
      <Defs>
        <LinearGradient id="challengeEmerald" x1="0%" y1="100%" x2="100%" y2="0%">
          <Stop offset="0" stopColor="#042E25" />
          <Stop offset=".6" stopColor="#075440" />
          <Stop offset="1" stopColor="#087558" />
        </LinearGradient>
        <LinearGradient id="challengeLight" x1="0%" y1="85%" x2="90%" y2="0%">
          <Stop offset="0" stopColor="#72E8B5" stopOpacity="0" />
          <Stop offset="1" stopColor="#A3FFD1" stopOpacity=".24" />
        </LinearGradient>
      </Defs>
      <Rect width="350" height="250" fill="url(#challengeEmerald)" />
      <Path d="M48 258 C204 137 272 262 356 28 L356 260Z" fill="url(#challengeLight)" />
      <Path d="M48 258 C204 137 272 262 356 28" fill="none" stroke="#BCFFDB" strokeOpacity=".24" />
      {[0, 1, 2, 3].map(i => <Path key={i}
        d={`M -30 ${190 + i * 12} C 45 ${160 + i * 10} 180 ${315 + i * 5} 360 ${105 + i * 14}`}
        fill="none" stroke="#D5FFE9" strokeOpacity=".12" />)}
    </Svg>
  </View>;
}

function DayRing({ plan, am }: Pick<CardProps, 'plan' | 'am'>) {
  const { fontScale } = useWindowDimensions();
  const size = Math.round(98 * Math.min(Math.max(fontScale, 1), 1.35));
  const length = 2 * Math.PI * 44;
  const turns = plan.done / targetDays;
  return <View accessible accessibilityRole="progressbar"
    accessibilityLabel={am ? 'የትምህርት ቀናት' : 'Learning days'}
    accessibilityValue={{ min: 0, max: targetDays, now: plan.done }}
    style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
    <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }} accessible={false}>
      <Circle cx={50} cy={50} r={38} fill="#042E2570" stroke="#C0FFE42B" />
      <Circle cx={50} cy={50} r={44} stroke="#FFFFFF42" fill="none" strokeWidth={8}
        strokeDasharray={[length / targetDays - 2, 2]} transform="rotate(-90 50 50)" />
      {turns > 0 && <Circle cx={50} cy={50} r={44} stroke="#72E8B5" strokeWidth={8} fill="none"
        strokeDasharray={[length * turns, length]} transform="rotate(-90 50 50)" />}
      {turns > 0 && turns < 1 && <Circle
        cx={50 + 44 * Math.sin(2 * Math.PI * turns)} cy={50 - 44 * Math.cos(2 * Math.PI * turns)}
        r={4.5} fill="white" stroke="#72E8B5" strokeWidth={2} />}
    </Svg>
    <Text maxFontSizeMultiplier={1.35} style={{ fontFamily: fonts.extraBold, color: 'white', fontSize: 29, lineHeight: 35 }}>{plan.done}</Text>
    <Text maxFontSizeMultiplier={1.35} style={{ fontFamily: am ? fonts.ethiopic : fonts.bold, color: '#CFF7E6', fontSize: 12, lineHeight: 18 }}>
      {am ? 'ከ' + targetDays : 'of ' + targetDays}
    </Text>
  </View>;
}

export function ChallengeCard({ plan, am, title, lessonTitle, children }: CardProps & { title: string; lessonTitle?: string }) {
  const [details, setDetails] = useState(false);
  const narrow = useWindowDimensions().width < 360;
  const complete = plan.done === targetDays;
  const status = complete ? (am ? 'አጠናቀዋል!' : 'Challenge complete!') : plan.today
    ? (am ? 'ዛሬን አጠናቀዋል' : 'Done for today') : (am ? 'ቀን ' : 'Day ') + (plan.done + 1);
  const caption = complete ? (am ? 'የ30 ቀናት ልምምድ አጠናቀዋል።' : 'You practiced on 30 different days.')
    : plan.today ? (am ? 'ሌላ ቀን ለመጨመር ነገ ይመለሱ።' : 'Come back tomorrow to add another day.')
      : lessonTitle ?? (am ? 'ዛሬን ለመቁጠር አንድ ልምምድ ያድርጉ።' : 'Complete one activity to count today.');
  const help = am ? 'ቀናትና XP እንዴት ይቆጠራሉ?' : 'How days and XP work';
  return <>
    <ReferenceCard style={{ backgroundColor: '#042E25', borderWidth: 0, overflow: 'hidden', padding: 18, paddingTop: 12, gap: 13 }}>
      <ChallengeBackdrop />
      <Row style={{ flexWrap: 'wrap' }}>
        <View accessibilityRole="header" style={{ flexGrow: 1, flexBasis: narrow ? 142 : 172 }}>
          <Label color="white" bold size={narrow ? 16 : 19}>{title}</Label>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${plan.xp} XP. ${help}`}
          onPress={() => setDetails(true)} style={({ pressed }) => ({ justifyContent: 'center', minHeight: 48, opacity: pressed ? 0.7 : 1 })}>
          <Row style={{ gap: 6, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 20, backgroundColor: '#022F2866', borderColor: '#CBFDE862', borderTopColor: '#CBFDE89A', borderWidth: 1 }}>
            <Label bold size={13} color="white">{plan.xp} XP</Label>
            <Icon name="information-circle-outline" color="#CCF7E2" size={17} />
          </Row>
        </Pressable>
      </Row>
      <Row style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 17, paddingBottom: 4 }}>
        <DayRing plan={plan} am={am} />
        <View style={{ gap: 4, flexBasis: 118, flexGrow: 1 }}>
          <Label bold color="white" size={plan.today || complete ? 19 : 25}>{status}</Label>
          <Label color="#D5F5E6" size={14}>{caption}</Label>
        </View>
      </Row>
      {children}
    </ReferenceCard>
    <Sheet visible={details} title={help} closeLabel={am ? 'ዝጋ' : 'Close'} onClose={() => setDetails(false)}>
      <Label>{am
        ? 'የትምህርት ጥያቄ ይመልሱ፣ አዲስ እንቆቅልሽ ይሞክሩ ወይም ግብይትዎን ይገምግሙ። እያንዳንዱ የUTC ቀን አንዴ ይቆጠራል። ቢያቋርጡም እንደገና አይጀምሩም።'
        : 'Check a lesson answer, answer a new puzzle or reflect on a trade. Each UTC day counts once. Missed days never reset your progress.'}</Label>
      <Label bold>{am ? 'የተማሩበት ቀን' : 'Each learning day'} · +{dayXP} XP</Label>
      <Label bold>{am ? 'የተጠናቀቀ ትምህርት' : 'Each completed lesson'} · +{lessonXP} XP</Label>
      <Label muted>{am ? 'ነጥቦቹ በገንዘብ አይለወጡም።' : 'Points have no cash value.'}</Label>
    </Sheet>
  </>;
}

export function ChallengeAction({ label, onPress, icon }: { label: string; onPress: () => void; icon: React.ComponentProps<typeof Icon>['name'] }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 18,
      paddingVertical: 10, paddingLeft: 16, paddingRight: 10, backgroundColor: pressed ? '#C8EEDC' : '#F7FFFA' })}>
    <Icon name={icon} color="#006B50" size={20} />
    <Label bold color="#042E25" style={{ flex: 1 }}>{label}</Label>
    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#006B50', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="arrow-forward" color="white" size={18} />
    </View>
  </Pressable>;
}

type WeekProps = CardProps & { records: Parameters<typeof weeklyActivity> };

function WeekDetails({ records, plan, am }: Omit<WeekProps, 'children'>) {
  const { colors, accent } = useProgressColors();
  // Build the breakdown only on demand and use the same UTC buckets as the weekly review.
  const week = weeklyActivity(...records).activity.slice(-7);
  const date = new Intl.DateTimeFormat(am ? 'am-ET-u-ca-gregory' : 'en-US', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
  return <>
    <Label muted size={13}>{am ? 'የሳምንቱ ግብ ዛሬን ጨምሮ ባለፉት 7 የUTC ቀናት ውስጥ ለ' + weeklyGoal + ' ቀናት መማር ነው።'
      : `Practice on ${weeklyGoal} different days to meet your weekly goal. The last 7 days include today and roll forward at midnight UTC.`}</Label>
    {plan.week.map(({ day, active }, i) => {
      const { lesson, answered, reviews } = week[i];
      const items: string[] = [];
      if (lesson) items.push(am ? 'የትምህርት ልምምድ' : 'Lesson practice');
      if (answered) items.push(am ? `${answered} ጥያቄዎች` : `${answered} ${answered === 1 ? 'puzzle' : 'puzzles'}`);
      if (reviews) items.push(am ? `${reviews} የግብይት ግምገማዎች` : `${reviews} trade ${reviews === 1 ? 'reflection' : 'reflections'}`);
      return <View key={day} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={active ? 'checkmark-circle' : 'remove-circle-outline'} size={22} color={active ? accent : colors.sub} />
        <View style={{ flex: 1, gap: 3 }}>
          <Label bold>{i === 6 ? (am ? 'ዛሬ · ' : 'Today · ') : ''}{date.format(new Date(day))}</Label>
          <Label muted size={13}>{items.length ? items.join(' · ') : am ? 'ምንም አልተመዘገበም' : 'No activity recorded'}</Label>
        </View>
      </View>;
    }).reverse()}
  </>;
}

export function ActivityWeek({ records, plan, am, children }: WeekProps) {
  const [details, setDetails] = useState(false);
  const { colors, dark, accent } = useProgressColors();
  const { fontScale, width } = useWindowDimensions();
  const track = dark ? '#284237' : '#DFEDE5';
  const title = am ? 'ያለፉት 7 ቀናት' : 'Last 7 days';
  const goalMet = plan.active >= weeklyGoal;
  const goalTitle = goalMet ? (am ? 'የሳምንቱን ግብ ደርሰዋል' : 'Weekly goal met') : (am ? 'የሳምንቱ ግብ' : 'Weekly goal');
  const weekdays = am ? ['እሑድ', 'ሰኞ', 'ማክ', 'ረቡ', 'ሐሙ', 'ዓርብ', 'ቅዳ'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const short = width < 360 || fontScale > 1.1;
  const diameter = width < 360 ? 28 : 34;
  const count = am ? `${plan.active}/7 ቀናት` : `${plan.active}/7 active`;
  return <ReferenceCard style={{ padding: 16, gap: 15 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${count}`}
      accessibilityHint={am ? 'የእያንዳንዱን ቀን ዝርዝር ይክፈቱ' : 'View activity by day'} onPress={() => setDetails(true)}
      style={({ pressed }) => ({ gap: 16, opacity: pressed ? 0.68 : 1 })}>
      <Row style={{ flexWrap: 'wrap' }}>
        <Label bold size={18}>{title}</Label>
        <Row style={{ gap: 3, borderRadius: 16, backgroundColor: dark ? '#183E30' : '#E2F5EB', paddingHorizontal: 9, paddingVertical: 4 }}>
          <Label bold color={accent} size={13}>{count}</Label>
          <Icon name="chevron-forward" color={accent} size={17} />
        </Row>
      </Row>
      <Row style={{ gap: 0 }}>
        {plan.week.map(({ day, active }, index) => {
          const today = index === 6;
          const weekday = weekdays[new Date(day).getUTCDay()];
          return <View key={day} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <Text maxFontSizeMultiplier={1.35} style={{ color: today ? accent : colors.sub, fontSize: 12, fontFamily: am ? fonts.ethiopic : fonts.bold }}>
              {short ? weekday.slice(0, 1) : weekday}
            </Text>
            <View style={{ height: diameter, width: diameter, borderRadius: diameter / 2, alignItems: 'center', justifyContent: 'center',
              backgroundColor: active ? accent : dark ? '#20342C' : '#EFF6F1',
              borderColor: today ? accent : 'transparent', borderWidth: 1.5 }}>
              <Text maxFontSizeMultiplier={1.35} style={{ fontFamily: fonts.bold, color: active ? colors.card : today ? accent : colors.text, fontSize: 13 }}>
                {Number(day.slice(-2))}
              </Text>
              {active && <View style={{ position: 'absolute', right: -4, bottom: -4, width: 14, height: 14, borderRadius: 8,
                backgroundColor: colors.card, justifyContent: 'center', alignItems: 'center' }}>
                <Icon name="checkmark-circle" size={14} color={accent} />
              </View>}
            </View>
            <View style={{ height: 4, width: 4, borderRadius: 2, backgroundColor: today ? accent : 'transparent' }} />
          </View>;
        })}
      </Row>
    </Pressable>
    <View style={{ height: 1, backgroundColor: colors.border }} />
    <View accessible accessibilityRole="progressbar" accessibilityLabel={goalTitle}
      accessibilityValue={{ min: 0, max: weeklyGoal, now: Math.min(plan.active, weeklyGoal) }} style={{ gap: 10 }}>
      <Row style={{ flexWrap: 'wrap' }}>
        <Row style={{ gap: 7, flexShrink: 1 }}>
          <Icon name={goalMet ? 'trophy' : 'flag-outline'} color={accent} size={18} />
          <Label bold size={15} style={{ flexShrink: 1 }}>{goalTitle}</Label>
        </Row>
        <Label color={accent} bold size={13}>{Math.min(plan.active, weeklyGoal)}/{weeklyGoal} {am ? 'ቀናት' : 'days'}</Label>
      </Row>
      <Row style={{ gap: 5 }}>
        {Array.from({ length: weeklyGoal }, (_, i) =>
          <View key={i} style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: i < plan.active ? accent : track }} />)}
      </Row>
    </View>
    {children}
    <Sheet visible={details} title={title} closeLabel={am ? 'ዝጋ' : 'Close'} onClose={() => setDetails(false)}>
      {details && <WeekDetails plan={plan} am={am} records={records} />}
    </Sheet>
  </ReferenceCard>;
}
