import { router } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { supportsSeasonAds } from '../../ads/seasonAd';
import { LessonSeasonUnlock } from '../../components/LessonSeasonUnlock';
import { Icon, Label, Row, Sheet } from '../../components/design';
import { CourseSwitch, LessonActivity, LessonButton, LessonStatus } from '../../components/LessonActivity';
import { LessonGlossary } from '../../components/LessonGlossary';
import { ReferenceScreen, referenceColors as c } from '../../components/reference';
import { canFinish, completeLesson, coursePath, getSeasonGate, openAttempt, suggestedReview, type SeasonGate } from '../../lib/lessonAttempts';
import { courseLanguage, exercises, type CourseLanguage } from '../../lib/lessonExercises';
import { useLessonProgress } from '../../lib/lessonProgress';
import { type Lesson, lessonChapters, lessons } from '../../lib/lessons';
import { fonts } from '../../lib/theme';
import { responsiveLayout } from '../../lib/responsiveLayout';
import { useWorkspace } from '../../lib/workspace';

const amChapters: Record<string, string> = {
  'why-trade': 'ለምን እንገበያያለን?',
  'market-basics': 'ገበያዎችን ማወቅ',
  'read-charts': 'ግራፍ ማንበብ',
  'technical-tools': 'የግራፍ መሣሪያዎች',
  'risk-management': 'ስጋትን መቆጣጠር',
  'trade-plans': 'የግብይት ዕቅድ ማውጣት',
  psychology: 'አስተሳሰብን ማዳበር',
  'practice-lab': 'የልምምድ ሂሳብዎ',
  'review-grow': 'መለካትና መሻሻል',
};
const numberOf = (lesson: Lesson) => lessons.indexOf(lesson) + 1;

export default function Learn() {
  const { language, completed, bookmarks, toggle, loaded, update } = useWorkspace();
  const store = useLessonProgress();
  const [override, setOverride] = useState<CourseLanguage>();
  const lang = override ?? courseLanguage(language);
  const am = lang === 'am';
  const direction = language === 'ar' ? 'row-reverse' : 'row';
  const title = (item: Lesson) => am ? exercises[item.id].titleAm : item.title;
  const chapterTitle = (item: typeof lessonChapters[number]) => am ? amChapters[item.id] : item.title;
  const { width, height } = useWindowDimensions();
  const compact = responsiveLayout({ width, height }).compactHeight;
  const { next, count, unlocked } = useMemo(() => coursePath(completed), [completed]);
  const nextLesson = next ?? lessons[0];
  const review = suggestedReview(store.value);
  const [chapterId, setChapterId] = useState<string>();
  const [lesson, setLesson] = useState<Lesson>();
  const [offer, setOffer] = useState<SeasonGate & { practice?: number }>();
  const activeId = useRef<string | undefined>(undefined);
  const [chaptersVisible, setChaptersVisible] = useState(false);
  const [libraryVisible, setLibraryVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const chapter = lessonChapters.find(item => item.id === (chapterId ?? nextLesson.chapterId)) ?? lessonChapters[0];
  const chapterIndex = lessonChapters.indexOf(chapter);
  const chapterLessons = lessons.filter(item => item.chapterId === chapter.id);
  const chapterCompleted = chapterLessons.filter(item => completed.includes(item.id)).length;
  const ready = loaded && store.ready;
  const gateFor = (item: Lesson, saved = completed) =>
    supportsSeasonAds ? getSeasonGate(store.value, numberOf(item), saved) : null;
  const nextGate = ready && next ? gateFor(next) : null;
  const openLesson = (item: Lesson) => {
    if (!ready || !unlocked(item.id)) return;
    const gate = gateFor(item);
    if (gate) {
      setLibraryVisible(false);
      if (gate.eligible) setOffer(gate);
      return;
    }
    setOffer(undefined);
    store.update(previous => openAttempt(previous, 'course', item.id));
    setChapterId(item.chapterId);
    setLibraryVisible(false);
    activeId.current = item.id;
    setLesson(item);
  };
  const openPractice = (item: Lesson) => {
    // The previous version may already have granted access to this season.
    if (!ready) return;
    setLibraryVisible(false);
    const gate = gateFor(item);
    if (gate?.eligible) { setOffer({ ...gate, practice: numberOf(item) }); return; }
    setOffer(undefined);
    router.push({ pathname: '/mini-lesson', params: { number: String(numberOf(item)), lang } });
  };
  const reviewing = !!lesson && completed.includes(lesson.id);
  const finishLesson = () => {
    if (!ready || !lesson || activeId.current !== lesson.id || !unlocked(lesson.id) || !canFinish(lesson.id, store.value.course[lesson.id])) return;
    activeId.current = undefined;
    const saved = completeLesson(store.value, completed, lesson.id);
    if (saved !== completed) update({ completed: saved });
    const following = coursePath(saved).next;
    if (following && !reviewing) {
      // Never create a course attempt in a locked season, even on auto-advance.
      const gate = gateFor(following, saved);
      if (gate) {
        setLesson(undefined);
        setChapterId(following.chapterId);
        if (gate.eligible) setOffer(gate);
        return;
      }
      store.update(previous => openAttempt(previous, 'course', following.id));
      activeId.current = following.id;
      setChapterId(following.chapterId);
      setLesson(following);
    } else setLesson(undefined);
  };
  const query = search.trim().toLowerCase();
  const filtered = libraryVisible ? lessons.filter(item => (!savedOnly || bookmarks.includes(item.id))
    && (/^\d+$/.test(query) ? numberOf(item) === Number(query) :
      [item.title, item.category, exercises[item.id].titleAm, exercises[item.id].intro.en, exercises[item.id].intro.am]
        .some(value => value.toLowerCase().includes(query)))) : [];
  const rewardStatus = (gate: SeasonGate) => am ? 'ከ2 ማስታወቂያዎች ' + gate.earned + ' ተጠናቋል' : gate.earned + ' of 2 video ads completed';
  const status = (item: Lesson) => completed.includes(item.id) ? am ? 'ተጠናቋል · ይከልሱ' : 'Completed · Review'
    : !unlocked(item.id) ? am ? 'ለመክፈት የቀደሙትን ያጠናቅቁ' : 'Complete earlier lessons to unlock'
      : nextGate ? rewardStatus(nextGate)
      : store.value.course[item.id] ? am ? 'ይቀጥሉ' : 'In progress' : am ? 'ለመጀመር ዝግጁ' : 'Ready to start';
  const closeLabel = am ? 'ዝጋ' : 'Close';
  const chapterLabel = am ? 'ምዕራፍ' : 'Chapter';
  const lessonLabel = am ? 'ትምህርት' : 'Lesson';
  const libraryLabel = am ? 'የትምህርት ዝርዝር' : 'Lesson library';
  const invitation = am ? 'ዋጋው ጨመረ። አትርፌያለሁ?' : 'Price went up. Did I profit?';
  const challenge = am ? 'በትንተና ውስጥ የክፍያ ልምምዱን በነጻ ይሞክሩ' : 'Try the free fee challenge in Analyse';
  const starting = next === lessons[0] && !store.value.course[next.id];
  const continueLabel = nextGate ? am ? 'ዙር ' + nextGate.season + ' ይክፈቱ' : 'Unlock season ' + nextGate.season
    : !next ? am ? 'ትምህርቶቹን ይከልሱ' : 'Review lessons'
    : starting ? am ? 'ትምህርት 1 ይጀምሩ' : 'Start lesson 1'
      : am ? 'ትምህርት ' + numberOf(next) + ' ይቀጥሉ' : 'Continue lesson ' + numberOf(next);
  const finishLabel = reviewing ? am ? 'ክለሳ ይጨርሱ' : 'Finish review' : count + 1 === lessons.length ? am ? 'ትምህርቱን ያጠናቅቁ' : 'Finish course'
    : am ? 'አጠናቀው ይቀጥሉ' : 'Complete & continue';
  const langSwitch = <CourseSwitch language={lang} setLanguage={setOverride} />;

  return <ReferenceScreen contentStyle={{ maxWidth: 680, gap: compact ? 12 : 18 }}>
    <Row style={{ flexWrap: 'wrap', flexDirection: direction }}>
      <Label bold size={compact ? 23 : 28} color={c.ink} style={{ fontFamily: fonts.extraBold }}>{am ? 'ትምህርቶች' : 'Learn'}</Label>
      {langSwitch}
    </Row>
    <View style={{ padding: compact ? 14 : 20, gap: compact ? 10 : 15, borderRadius: 22, backgroundColor: c.charcoal }}>
      <Row style={{ flexWrap: 'wrap' }}>
        <Label size={13} color="#E4F0E4">{am ? 'ከ' + lessons.length + ' ውስጥ ' + count + ' ተጠናቋል' : count + ' of ' + lessons.length + ' complete'}</Label>
        <View accessibilityRole="progressbar" accessibilityLabel={am ? 'የትምህርት ሂደት' : 'Course completion'} accessibilityValue={{ min: 0, max: lessons.length, now: count }}
          style={{ flexGrow: 1, minWidth: 60, height: 6, borderRadius: 4, backgroundColor: '#525D54', overflow: 'hidden' }}>
          <View style={{ height: 6, width: `${count / lessons.length * 100}%`, backgroundColor: c.mint }} />
        </View>
      </Row>
      <Label size={compact ? 18 : 22} bold color="white">{title(nextLesson)}</Label>
      <LessonButton label={continueLabel} disabled={!ready} onPress={() => openLesson(nextLesson)} />
      {nextGate && <Label color="#E4F0E4" size={13}>{rewardStatus(nextGate)}</Label>}
      {supportsSeasonAds && starting && <Label color="#E4F0E4" size={13}>{am ? 'የመጀመሪያዎቹ 10 ትምህርቶች ያለ ማስታወቂያ ይቀርባሉ። ከዚያ በኋላ እያንዳንዱን ዙር ለመክፈት ሁለት የቪዲዮ ማስታወቂያዎችን ይመልከቱ።' : 'The first 10 lessons are ad-free. Two video ads unlock each new season.'}</Label>}
      {starting && <Label size={13} color="#E4F0E4">{am ? 'ለክፍያ የሚያስፈልገውን ምንዛሬ በመለየት ይጀምሩ።' : 'Start by matching each person’s payment to the currency they need.'}</Label>}
    </View>
    <LessonStatus language={lang} store={store} />
    {ready && review && <Pressable accessibilityRole="link" onPress={() => openPractice(review)} style={{ padding: 16, borderRadius: 18, backgroundColor: '#E4F3E7', gap: 6 }}>
      <Label bold color="#175337">{(am ? 'አጭር ክለሳ · ' : 'Quick review · ') + title(review)}</Label>
      <Label color={c.ink}>{am ? 'በመጀመሪያ ሙከራ ያመለጠዎትን እንደገና ይለማመዱ። ውጤትዎ አይቀየርም።' : 'This took more than one try. Practice it again without changing your score.'}</Label>
    </Pressable>}
    <Row style={{ flexWrap: 'wrap', flexDirection: direction }}>
      <Pressable accessibilityRole="button" onPress={() => setLibraryVisible(true)} style={{ minHeight: 46, justifyContent: 'center' }}>
        <Label bold color="#24563B" style={{ textDecorationLine: 'underline' }}>{libraryLabel}</Label>
      </Pressable>
      <LessonGlossary language={lang} />
    </Row>
    <Pressable accessibilityRole="link" accessibilityLabel={invitation + ' ' + challenge} onPress={() => router.push('/puzzle?code=PW21')}
      style={({ pressed }) => ({ minHeight: 48, alignItems: 'center', flexDirection: direction, gap: 10, paddingVertical: 8, opacity: pressed ? .65 : 1 })}>
      <Icon name="stats-chart-outline" color={c.green} />
      <View style={{ flex: 1 }}><Label size={15} bold color={c.ink}>{invitation}</Label><Label size={13} color="#515D53">{challenge}</Label></View>
      <Icon name={language === 'ar' ? 'arrow-back' : 'arrow-forward'} color={c.ink} />
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={am ? 'ምዕራፍ ይምረጡ' : 'Choose chapter'} onPress={() => setChaptersVisible(true)}
      style={{ borderRadius: 18, padding: 16, gap: 6, backgroundColor: chapter.color }}>
      <Row style={{ flexWrap: 'wrap' }}>
        <Label color="#49594E" bold>{chapterLabel + ' ' + (chapterIndex + 1) + ' / ' + lessonChapters.length}</Label>
        <Label bold>{chapterCompleted} / {chapterLessons.length}</Label>
      </Row>
      <Row><Label size={20} bold style={{ flex: 1 }}>{chapterTitle(chapter)}</Label><Icon name="chevron-down" color={c.ink} /></Row>
    </Pressable>
    <View style={{ paddingHorizontal: 4 }}>
      {chapterLessons.map((item, index) => {
        const done = completed.includes(item.id);
        const active = unlocked(item.id);
        const disabled = !active || !ready;
        const locked = !active || !!gateFor(item);
        const number = numberOf(item);
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={lessonLabel + ' ' + number + ' · ' + title(item) + '. ' + status(item)}
          accessibilityState={{ disabled }} disabled={disabled} onPress={() => openLesson(item)}
          style={({ pressed }) => ({ flexDirection: direction, minHeight: 86, alignItems: 'center', gap: 16, opacity: pressed ? .7 : 1 })}>
          <View style={{ width: 48, alignSelf: 'stretch', alignItems: 'center' }}>
            <View style={{ width: 3, flex: 1, backgroundColor: !index ? 'transparent' : active ? '#5EAC8D' : '#D3DDD5' }} />
            <View style={{ width: 46, height: 46, justifyContent: 'center', alignItems: 'center', borderRadius: 23, backgroundColor: done ? '#C5F6DB' : active ? c.ink : '#E3E8E2' }}>
              {done ? <Icon name="checkmark" color="#155B46" /> : !locked ? <Label bold size={17} color="white">{number}</Label> : <Icon name="lock-closed-outline" color="#526154" />}
            </View>
            <View style={{ width: 3, flex: 1, backgroundColor: index === chapterLessons.length - 1 ? 'transparent' : done ? '#5EAC8D' : '#D3DDD5' }} />
          </View>
          <View style={{ flex: 1, gap: 4, paddingVertical: 14 }}>
            <Label size={13} color="#515D53">{lessonLabel + ' ' + number}</Label>
            <Label bold size={17} color={active ? c.ink : '#536057'}>{title(item)}</Label>
            {active && <Label size={13} color="#23563E">{status(item)}</Label>}
          </View>
          {bookmarks.includes(item.id) && <Icon name="bookmark" color="#285338" />}
        </Pressable>;
      })}
    </View>
    <Pressable accessibilityRole="button" onPress={() => setChaptersVisible(true)} style={{ minHeight: 46, alignItems: 'center', justifyContent: 'center' }}>
      <Label bold color="#24563B">{am ? 'ሁሉንም ምዕራፎች ይመልከቱ' : 'Explore all chapters'}</Label>
    </Pressable>
    <Label size={13} color="#515D53">{am ? 'ሂደትዎ በዚህ መሣሪያ ይቀመጣል። ገንዘቡ ለልምምድ ብቻ ነው። የአማርኛ ትርጉሙ ረቂቅ ነው፣ የቋንቋ ባለሙያ ግምገማ ይጠብቃል።' : 'Your progress stays on this device. All examples use virtual funds. The Amharic translation is a draft awaiting fluent review.'}</Label>

    <Sheet visible={chaptersVisible} title={am ? 'ምዕራፎች' : 'Chapters'} closeLabel={closeLabel} onClose={() => setChaptersVisible(false)}>
      {chaptersVisible && lessonChapters.map((item, index) => {
        const done = item.lessonIds.filter(id => completed.includes(id)).length;
        return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === chapter.id }}
          onPress={() => { setChapterId(item.id); setChaptersVisible(false); }}
          style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: item.id === chapter.id ? c.ink : c.line, backgroundColor: item.color, gap: 4 }}>
          <Label size={13}>{chapterLabel + ' ' + (index + 1) + ' · ' + done + '/' + item.lessonIds.length}</Label><Label size={17} bold>{chapterTitle(item)}</Label>
        </Pressable>;
      })}
    </Sheet>

    <Sheet visible={libraryVisible} title={libraryLabel} closeLabel={closeLabel} onClose={() => setLibraryVisible(false)}>
      <TextInput accessibilityLabel={am ? 'ትምህርቶች ይፈልጉ' : 'Search lessons'} value={search} onChangeText={setSearch} placeholder={am ? 'ርዕስ ወይም ቁጥር ይፈልጉ' : 'Search by topic or number'} placeholderTextColor="#56615A"
        style={{ minHeight: 50, padding: 12, fontSize: 16, borderWidth: 1, borderColor: '#92A199', borderRadius: 14, color: c.ink, fontFamily: am ? fonts.ethiopic : fonts.medium }} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: savedOnly }} onPress={() => setSavedOnly(value => !value)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={savedOnly ? 'checkbox' : 'square-outline'} color={c.blue} /><Label style={{ flex: 1 }}>{am ? 'የተቀመጡ ትምህርቶች ብቻ' : 'Saved lessons only'}</Label>
      </Pressable>
      {!filtered.length && <Label>{am ? 'የሚዛመድ ትምህርት የለም። ሌላ ቃል ይሞክሩ።' : 'No lessons match. Try another search or save a lesson for later.'}</Label>}
      {filtered.map(item => <View key={item.id} style={{ paddingBottom: 10, borderBottomWidth: 1, borderColor: c.line }}>
        <Pressable disabled={!ready || !unlocked(item.id)} accessibilityRole="button" accessibilityState={{ disabled: !ready || !unlocked(item.id) }} onPress={() => openLesson(item)} style={{ minHeight: 52, gap: 4 }}>
          <Label bold>{numberOf(item) + '. ' + title(item)}</Label><Label size={13} color="#515D53">{status(item)}</Label>
        </Pressable>
        <Pressable accessibilityRole="link" disabled={!ready} accessibilityState={{ disabled: !ready }} accessibilityLabel={(am ? 'ያለ ውጤት ይለማመዱ · ' : 'Practice without credit · ') + title(item)} onPress={() => openPractice(item)} style={{ minHeight: 44, justifyContent: 'center', opacity: ready ? 1 : 0.5 }}>
          <Label bold color="#24563B">{am ? 'ያለ ውጤት ይለማመዱ' : 'Practice without credit'}</Label>
        </Pressable>
      </View>)}
    </Sheet>

    {offer && <LessonSeasonUnlock key={offer.season} offer={offer} language={lang}
      onClose={() => setOffer(undefined)} onStart={() => offer.practice ? openPractice(lessons[offer.practice - 1]) : openLesson(lessons[offer.first - 1])} />}
    <Sheet visible={!!lesson} scrollKey={lesson?.id} title={lessonLabel + ' ' + (lesson ? numberOf(lesson) : '') + ' / ' + lessons.length} closeLabel={closeLabel} onClose={() => setLesson(undefined)}>
      {lesson && <>
        <Row style={{ flexWrap: 'wrap' }}>
          {langSwitch}
          <Pressable accessibilityRole="button" accessibilityLabel={bookmarks.includes(lesson.id) ? am ? 'ከተቀመጡ ትምህርቶች ያስወግዱ' : 'Unsave lesson' : am ? 'ትምህርቱን ያስቀምጡ' : 'Save lesson'}
            onPress={() => toggle('bookmarks', lesson.id)} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={bookmarks.includes(lesson.id) ? 'bookmark' : 'bookmark-outline'} color={c.ink} />
          </Pressable>
        </Row>
        <LessonActivity lesson={lesson} mode="course" review={reviewing} language={lang} finishLabel={finishLabel} onFinish={finishLesson} />
      </>}
    </Sheet>
  </ReferenceScreen>;
}
