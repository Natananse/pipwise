import React from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { act, canFinish, canSubmit, matchesField, numericAnswer, result, type Attempt, type AttemptAction, type LessonMode } from '../lib/lessonAttempts';
import { exercises, type CourseLanguage } from '../lib/lessonExercises';
import { useLessonProgress } from '../lib/lessonProgress';
import { type Lesson } from '../lib/lessons';
import { fonts } from '../lib/theme';
import { AppButton, Icon, Label, Row } from './design';
import { LessonChart } from './LessonChart';
import { LessonReading } from './LessonReading';

export function LessonButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{ disabled }}
    onPress={onPress} style={({ pressed }) => ({ minHeight: 54, borderRadius: 26, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: disabled ? '#E6EEE9' : pressed ? '#075440' : '#006B50', justifyContent: 'center' })}>
    <Label bold size={16} color={disabled ? '#465D53' : 'white'} style={{ textAlign: 'center' }}>{label}</Label>
  </Pressable>;
}

export function CourseSwitch({ language, setLanguage }: { language: CourseLanguage; setLanguage: (language: CourseLanguage) => void }) {
  const am = language === 'am';
  return <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የትምህርቱን ቋንቋ ወደ እንግሊዝኛ ይቀይሩ' : 'Switch lessons to Amharic'}
    onPress={() => setLanguage(am ? 'en' : 'am')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 6,
      paddingHorizontal: 13, flexShrink: 1, borderRadius: 24, backgroundColor: pressed ? '#CEE8DA' : '#E2F5EB' })}>
    <Icon name="language-outline" color="#075440" size={19} /><Label bold color="#075440" style={{ flexShrink: 1 }}>{am ? 'English' : 'አማርኛ'}</Label>
  </Pressable>;
}

export function LessonStatus({ language, store }: { language: CourseLanguage; store: ReturnType<typeof useLessonProgress> }) {
  const am = language === 'am';
  if (store.saving) return <View accessibilityLiveRegion="polite">
    <Label>{am ? 'ሂደትዎ እየተቀመጠ ነው…' : 'Saving progress…'}</Label>
  </View>;
  if (store.error) return <View accessibilityRole="alert" style={{ gap: 8 }}>
    <Label color="#9D3233">{store.ready
      ? am ? 'ለውጦቹ ገና አልተቀመጡም። እንደገና ይሞክሩ።' : 'Changes are only in memory. Retry saving on this device.'
      : am ? 'የተቀመጠውን ልምምድ መክፈት አልተቻለም። መረጃዎ አልተቀየረም።' : 'Unable to restore the activity. Your saved copy is unchanged.'}</Label>
    <AppButton label={am ? 'እንደገና ይሞክሩ' : 'Retry'} variant="secondary" onPress={store.retry} />
  </View>;
  if (!store.ready) return <Label>{am ? 'ትምህርቶች እየተከፈቱ ነው…' : 'Loading lessons…'}</Label>;
  return null;
}

type Controls = {
  id: string;
  language: CourseLanguage;
  attempt: Attempt;
  dispatch: (action: AttemptAction) => void;
};

function Numbers({ id, language, attempt, dispatch }: Controls) {
  const am = language === 'am';
  const { answers, checked } = attempt;
  return <View style={{ gap: 14 }}>
    <Label size={13} color="#525E55">{am ? 'ለአስርዮሽ ነጥብ ወይም ኮማ ይጠቀሙ። ሺህ መለያና አሃድ አያስገቡ።' : 'Use a point or comma for decimals. Leave out thousands separators and units.'}</Label>
    {exercises[id].fields.map((field, i) => {
      const text = answers[i];
      const invalid = !!text && numericAnswer(text) === null;
      const minus = /^[-−]/.test(text);
      const match = checked && matchesField(text, field);
      const change = (value: string) => dispatch({ type: 'input', field: i, text: value });
      return <View key={i} style={{ gap: 6 }}>
        <Label bold>{field.label[language]}</Label>
        <Row>
          <TextInput value={text} editable={!checked} maxLength={32} accessibilityLabel={field.label[language]} inputMode="decimal"
            onChangeText={change} style={{ flex: 1, minWidth: 50, minHeight: 54, padding: 12, borderWidth: 1.5, fontSize: 19, color: '#202622', fontFamily: fonts.bold, borderRadius: 14, borderColor: invalid || checked && !match ? '#A3363D' : '#809989' }} />
          {!checked && <Pressable accessibilityRole="button" accessibilityLabel={(am ? 'ምልክት ይቀይሩ · ' : 'Change sign · ') + field.label[language]}
            onPress={() => change(minus ? text.slice(1) : '-' + text.replace(/^\+/, ''))}
            style={{ minHeight: 52, minWidth: 52, borderRadius: 14, backgroundColor: '#EBEFE7', justifyContent: 'center', alignItems: 'center' }}>
            <Label bold size={20}>±</Label>
          </Pressable>}
        </Row>
        {invalid && <Label color="#9D3233">{am ? 'ትክክለኛ ቁጥር ያስገቡ።' : 'Enter a valid number.'}</Label>}
        {checked && <Label color={match ? '#105D41' : '#9D3233'}>{match ? am ? '✓ ተዛምዷል' : '✓ Matches' :
          (Math.sign(numericAnswer(text)!) * Math.sign(field.expected) < 0
            ? am ? 'ምልክቱን ያጣሩ። ' : 'Check the sign. '
            : am ? 'መጠኑን ያጣሩ። ' : 'Check the amount. ') +
          (am ? 'የሚጠበቀው ' : 'Expected ') + (field.decimals === undefined ? field.expected : field.expected.toFixed(field.decimals))}</Label>}
      </View>;
    })}
  </View>;
}

function Choices({ id, language, attempt, dispatch }: Controls) {
  const { choices, kind, prompt } = exercises[id];
  const am = language === 'am';
  const { answers, checked } = attempt;
  const order = kind === 'order';
  const find = (key: string) => choices.find(x => x.id === key)!;
  return <View accessibilityRole={order ? undefined : 'radiogroup'} accessibilityLabel={prompt[language]} style={{ gap: 9 }}>
    {order && <>
      {answers.map((key, index) => <Label key={key} bold>{index + 1 + '. ' + find(key).label[language]}</Label>)}
      {!!answers.length && !checked && <AppButton variant="secondary" compact label={am ? 'የመጨረሻ ምርጫን ይመልሱ' : 'Undo last step'} onPress={() => dispatch({ type: 'undo' })} />}
    </>}
    {attempt.order.map(key => {
      const picked = answers.includes(key);
      if (order && picked) return null;
      const correct = checked && key === 'match';
      const label = find(key).label[language];
      const status = correct ? am ? 'ትክክለኛ መልስ' : 'Correct answer' : picked && checked ? am ? 'የእርስዎ ምርጫ' : 'Your choice' : '';
      return <Pressable key={key} accessibilityRole={order ? 'button' : 'radio'} accessibilityLabel={label + (status ? ' · ' + status : '')}
        accessibilityState={{ disabled: checked, checked: order ? undefined : picked }} disabled={checked}
        onPress={() => dispatch({ type: 'select', choice: key })}
        style={({ pressed }) => ({ minHeight: 54, padding: 13, borderRadius: 16, flexDirection: 'row', gap: 10, alignItems: 'center', opacity: pressed ? .7 : 1,
          borderWidth: 1.5, borderColor: correct ? '#18775F' : picked ? checked ? '#B83A33' : '#006B50' : '#CED7D0',
          backgroundColor: correct ? '#DEF8E9' : picked ? checked ? '#FFF1EE' : '#E2F5EB' : 'white' })}>
        <Icon name={order ? 'add-circle-outline' : correct ? 'checkmark-circle' : picked ? checked ? 'close-circle' : 'radio-button-on' : 'radio-button-off'} color="#26392C" />
        <View style={{ flex: 1 }}>
          <Label bold={picked || correct} size={15} color="#202622">{label}</Label>
          {!!status && <Label size={12} color={correct ? '#075440' : '#9D3233'}>{status}</Label>}
        </View>
      </Pressable>;
    })}
  </View>;
}

function ManualClose({ attempt, language, dispatch }: Controls) {
  const am = language === 'am';
  return <View style={{ padding: 14, gap: 8, borderRadius: 16, backgroundColor: '#EEF4E9' }}>
    <Label bold>{am ? 'የምሳሌ ፖርትፎሊዮ · አንድ አሃድ' : 'Example portfolio · One unit'}</Label>
    <Label>{am ? 'መግቢያ $100 · ግብ $102 · ከፍተኛ $102.20' : 'Entry $100 · Target $102 · High $102.20'}</Label>
    {attempt.step === 2 ? <Label bold>{am ? 'ተዘግቷል · የተመዘገበ መውጫ $101.50' : 'Closed · Recorded exit $101.50'}</Label> : <>
      <Label>{am ? 'ክፍት · የአሁን ዋጋ $101.50' : 'Open · Current mark $101.50'}</Label>
      <LessonButton label={attempt.step ? am ? 'የምሳሌውን መዘጋት ያረጋግጡ' : 'Confirm example close' : am ? 'የምሳሌውን ግብይት ይዝጉ' : 'Close example position'} onPress={() => dispatch({ type: 'step', next: attempt.step + 1 })} />
    </>}
  </View>;
}

function Explanation({ id, attempt, language }: Omit<Controls, 'dispatch'>) {
  const { choices, kind, solution } = exercises[id];
  const score = result(id, attempt);
  const am = language === 'am';
  const missed = score !== false ? undefined : kind === 'order'
    ? choices.find((choice, i) => attempt.answers[i] !== choice.id)
    : choices.find(choice => choice.id === attempt.answers[0]);
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ backgroundColor: score === false ? '#FFF0EB' : '#E5F6EC', borderRadius: 16, padding: 16, gap: 7 }}>
    <Label bold color={score === false ? '#8A2D2F' : '#10563E'} size={16}>{score === null ? am ? 'ራስዎን ይገምግሙ' : 'Review your note' : score ? am ? '✓ ስለምን እንደሚሠራ' : '✓ Why it works' : am ? 'እንደገና ይመልከቱ' : 'Take another look'}</Label>
    {missed && <Label size={15}>{missed.feedback[language]}</Label>}
    <Label size={15}>{solution[language]}</Label>
  </View>;
}

type ActivityProps = {
  lesson: Lesson;
  language: CourseLanguage;
  mode: LessonMode;
  review: boolean;
  finishLabel: string;
  onFinish: () => void;
};
export function LessonActivity({ lesson, language, mode, review, finishLabel, onFinish }: ActivityProps) {
  const { id } = lesson;
  const am = language === 'am';
  const store = useLessonProgress();
  const attempt = store.value[mode][id];
  const { kind, titleAm, intro, prompt } = exercises[id];
  if (!store.ready || !attempt) return <LessonStatus language={language} store={store} />;
  const dispatch = (action: AttemptAction) => store.update(previous => act(previous, mode, id, attempt.round, action));
  const controls = { id, language, attempt, dispatch };
  const isReflection = kind === 'reflect';
  const reveal = id === 'trade-journal' || id === 'backtesting';
  const canAnswer = (id !== 'manual-targets' || attempt.step === 2) && (id !== 'chart-types' || attempt.step === 1);
  const passed = canFinish(id, attempt);
  return <View style={{ gap: 16 }}>
    <Label size={24} bold>{am ? titleAm : lesson.title}</Label>
    <Label size={16}>{intro[language]}</Label>
    <View style={{ height: 1, backgroundColor: '#DBE1DB' }} />
    <Label bold size={17}>{prompt[language]}</Label>
    {id === 'chart-types' && !attempt.checked && <AppButton variant="secondary"
      label={attempt.step ? am ? 'መስመር ያሳዩ' : 'Show line' : am ? 'ሻማዎችን ያሳዩ' : 'Show candles'}
      onPress={() => dispatch({ type: 'step', next: 1 - attempt.step })} />}
    <LessonChart id={id} language={language} attempt={attempt} />
    {id === 'manual-targets' && <ManualClose {...controls} />}
    {canAnswer && (kind === 'number' ? <Numbers {...controls} /> : isReflection ? <View style={{ gap: 8 }}>
      <Label size={13} color="#515D53">{am ? 'ለራስዎ ግምገማ ብቻ። ውጤት አይሰጠውም።' : 'For your own review. This note is unscored.'}</Label>
      <TextInput accessibilityLabel={am ? 'የእርስዎ ማስታወሻ' : 'Your note'} multiline editable={!attempt.checked} value={attempt.answers[0]} maxLength={600}
        onChangeText={text => dispatch({ type: 'input', field: 0, text })}
        style={{ minHeight: 118, padding: 12, fontSize: 16, lineHeight: 26, fontFamily: am ? fonts.ethiopic : fonts.medium, color: '#202622', borderRadius: 14, borderWidth: 1, borderColor: '#708174', textAlignVertical: 'top' }} />
    </View> : <Choices {...controls} />)}
    <LessonStatus language={language} store={store} />
    {canAnswer && (!attempt.checked
      ? <LessonButton label={reveal ? am ? 'ያስቀምጡና ይግለጡ' : 'Save and reveal' : isReflection ? am ? 'ከምሳሌው ጋር ያነጻጽሩ' : 'Compare with example' : am ? 'መልስ ያረጋግጡ' : 'Check answer'}
          disabled={!canSubmit(id, attempt)} onPress={() => dispatch({ type: 'check', review })} />
      : <>
        <Explanation id={id} attempt={attempt} language={language} />
        <LessonReading key={`${id}-${attempt.round}`} lesson={lesson} language={language} />
        {passed && <LessonButton label={isReflection ? (am ? 'መልሴን ገምግሜአለሁ · ' : 'I reviewed my answer · ') + finishLabel : finishLabel} onPress={onFinish} />}
        {!passed ? <LessonButton label={am ? 'እንደገና ይሞክሩ' : 'Try again'} onPress={() => dispatch({ type: 'retry' })} />
          : !isReflection && <AppButton label={am ? 'አዲስ ሙከራ' : 'New attempt'} variant="secondary" onPress={() => dispatch({ type: 'retry' })} />}
      </>)}
  </View>;
}
