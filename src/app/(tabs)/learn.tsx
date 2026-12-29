import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { supportsSeasonAds } from '../../ads/seasonAd';
import { LessonSeasonUnlock } from '../../components/LessonSeasonUnlock';
import { CourseCertificate } from '../../components/CourseCertificate';
import { Icon, Label, Row, Sheet } from '../../components/design';
import { CourseSwitch, LessonActivity, LessonButton, LessonStatus } from '../../components/LessonActivity';
import { LessonGlossary } from '../../components/LessonGlossary';
import { ReferenceScreen, referenceColors as c } from '../../components/reference';
import { canFinish, completeLesson, coursePath, getSeasonGate, lessonSeasons, openAttempt, suggestedReview, type SeasonGate } from '../../lib/lessonAttempts';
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
const lessonInfo = new Map(lessonSeasons.flatMap(group => group.lessons.map((item, index) =>
  [item, { number: group.first + index, group }] as const)));
const numberOf = (lesson: Lesson) => lessonInfo.get(lesson)!.number;
// The shared bottom sheet already scrolls. Mount the first two seasons, but
// always search/filter the entire course before limiting the rendered rows.
const libraryBatch = 20;
type Selection = { season: number } | { chapter: string };
type Filter = 'all' | 'saved' | 'missed';

export default function Learn() {
  const { resumeLesson } = useLocalSearchParams<{ resumeLesson?: string }>();
  const focused = useIsFocused();
  const { language, completed, bookmarks, toggle, loaded, update, storageError } = useWorkspace();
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
  const [selection, setSelection] = useState<Selection>();
  const [lesson, setLesson] = useState<Lesson>();
  const [offer, setOffer] = useState<SeasonGate & { practice?: number }>();
  const activeId = useRef<string | undefined>(undefined);
  const [picker, setPicker] = useState<'seasons' | 'chapters'>();
  const [libraryVisible, setLibraryVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(libraryBatch);
  const currentSeason = lessonInfo.get(nextLesson)!.group;
  const season = selection && 'season' in selection ? lessonSeasons[selection.season - 1] : currentSeason;
  const chapter = selection && 'chapter' in selection ? lessonChapters.find(item => item.id === selection.chapter) : undefined;
  const entries = chapter ? lessons.filter(item => item.chapterId === chapter.id) : season.lessons;
  const completedIn = (items: Lesson[]) => items.filter(item => completed.includes(item.id)).length;
  const doneCount = completedIn(entries);
  const ready = loaded && store.ready;
  // A library can contain 83 lessons but only nine distinct access checks.
  const gates = useMemo(() => ready && supportsSeasonAds
    ? lessonSeasons.map(group => getSeasonGate(store.value, group.first, completed))
    : [], [ready, store.value, completed]);
  const gateFor = (item: Lesson) => gates[lessonInfo.get(item)!.group.season - 1] ?? null;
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
    if (!entries.includes(item)) setSelection(item === next ? undefined : { season: lessonInfo.get(item)!.group.season });
    setLibraryVisible(false);
    activeId.current = item.id;
    setLesson(item);
  };
  // A Progress link can resume only the current unlocked lesson. Consume even
  // stale links so they cannot open later when a season or lesson unlocks.
  const resumeNext = useEffectEvent((requested: string) => {
    if (!next || requested !== String(numberOf(next)) || nextGate || store.error) return;
    if (!activeId.current && !offer && !picker && !libraryVisible) openLesson(next);
  });
  useEffect(() => {
    if (!focused || !ready || resumeLesson === undefined) return;
    router.setParams({ resumeLesson: undefined });
    resumeNext(resumeLesson);
  }, [focused, ready, resumeLesson]);
  const openPractice = (item: Lesson) => {
    // The previous version may already have granted access to this season.
    if (!ready) return;
    const gate = gateFor(item);
    if (gate && !gate.eligible) return;
    setLibraryVisible(false);
    if (gate?.eligible) { setOffer({ ...gate, practice: numberOf(item) }); return; }
    setOffer(undefined);
    router.push({ pathname: '/mini-lesson', params: { number: String(numberOf(item)), lang } });
  };
  const reviewing = !!lesson && completed.includes(lesson.id);
  const closeLesson = () => {
    activeId.current = undefined;
    setLesson(undefined);
  };
  const finishLesson = () => {
    if (!ready || !lesson || activeId.current !== lesson.id || !unlocked(lesson.id) || !canFinish(lesson.id, store.value.course[lesson.id])) return;
    activeId.current = undefined;
    const saved = completeLesson(store.value, completed, lesson.id);
    if (saved !== completed) update({ completed: saved });
    const following = coursePath(saved).next;
    if (following && !reviewing) {
      // Never create a course attempt in a locked season, even on auto-advance.
      const gate = supportsSeasonAds ? getSeasonGate(store.value, numberOf(following), saved) : null;
      if (!entries.includes(following)) setSelection(undefined);
      if (gate) {
        setLesson(undefined);
        if (gate.eligible) setOffer(gate);
        return;
      }
      store.update(previous => openAttempt(previous, 'course', following.id));
      activeId.current = following.id;
      setLesson(following);
    } else setLesson(undefined);
  };
  const query = search.trim().toLowerCase();
  const filtered = libraryVisible ? lessons.filter(item => {
    if (filter === 'saved' && !bookmarks.includes(item.id)) return false;
    if (filter === 'missed' && store.value.first[item.id] !== false) return false;
    if (!query) return true;
    if (/^\d+$/.test(query)) return numberOf(item) === Number(query);
    const exercise = exercises[item.id];
    return [item.title, item.category, exercise.titleAm, exercise.intro.en, exercise.intro.am]
      .some(value => value.toLowerCase().includes(query));
  }) : [];
  const rewardStatus = (gate: SeasonGate) => am ? 'ከ2 ማስታወቂያዎች ' + gate.earned + ' ተጠናቋል' : gate.earned + ' of 2 video ads completed';
  const status = (item: Lesson) => !ready ? am ? 'በመጫን ላይ…' : 'Loading…'
    : completed.includes(item.id) ? am ? 'ተጠናቋል · ይከልሱ' : 'Completed · Review'
    : !unlocked(item.id) ? am ? 'ለመክፈት የቀደሙትን ያጠናቅቁ' : 'Complete earlier lessons to unlock'
      : nextGate ? rewardStatus(nextGate)
      : store.value.course[item.id] ? am ? 'ይቀጥሉ' : 'In progress' : am ? 'ለመጀመር ዝግጁ' : 'Ready to start';
  const closeLabel = am ? 'ዝጋ' : 'Close';
  const chapterLabel = am ? 'ምዕራፍ' : 'Chapter';
  const seasonLabel = am ? 'ዙር' : 'Season';
  const chooseSeason = am ? 'ዙር ይምረጡ' : 'Choose season';
  const chooseChapter = am ? 'ምዕራፍ ይምረጡ' : 'Choose chapter';
  const lessonLabel = am ? 'ትምህርት' : 'Lesson';
  const duration = (item: Lesson) => am ? 'ወደ ' + item.minutes + ' ደቂቃ' : 'About ' + item.minutes + ' min';
  const lessonRange = (group: typeof season) => (am ? 'ትምህርት ' : 'Lessons ') + group.first + '–' + group.last;
  const libraryLabel = am ? 'የትምህርት ዝርዝር' : 'Lesson library';
  const filters: [Filter, string][] = [['all', am ? 'ሁሉም' : 'All'], ['saved', am ? 'የተቀመጡ' : 'Saved'], ['missed', am ? 'የተሳሳትኳቸው' : 'Missed']];
  const invitation = am ? 'ዋጋው ጨመረ። አትርፌያለሁ?' : 'Price went up. Did I profit?';
  const challenge = am ? 'በትንተና ውስጥ የክፍያ ልምምዱን በነጻ ይሞክሩ' : 'Try the free fee challenge in Analyse';
  const starting = ready && next === lessons[0] && !store.value.course[next.id];
  const continueLabel = nextGate ? am ? 'ዙር ' + nextGate.season + ' ይክፈቱ' : 'Unlock season ' + nextGate.season
    : !next ? am ? 'ትምህርቶቹን ይከልሱ' : 'Review lessons'
    : starting ? am ? 'ትምህርት 1 ይጀምሩ' : 'Start lesson 1'
      : am ? 'ትምህርት ' + numberOf(next) + ' ይቀጥሉ' : 'Continue lesson ' + numberOf(next);
  const finishLabel = reviewing ? am ? 'ክለሳ ይጨርሱ' : 'Finish review' : count + 1 === lessons.length ? am ? 'ትምህርቱን ያጠናቅቁ' : 'Finish course'
    : am ? 'አጠናቀው ይቀጥሉ' : 'Complete & continue';
  const langSwitch = <CourseSwitch language={lang} setLanguage={setOverride} />;

  return <ReferenceScreen reserveDock contentStyle={{ maxWidth: 680, gap: compact ? 12 : 16 }}>
    <Row style={{ flexWrap: 'wrap', flexDirection: direction }}>
      <Label bold size={compact ? 23 : 28} color={c.ink} style={{ fontFamily: fonts.extraBold }}>{am ? 'ትምህርቶች' : 'Learn'}</Label>
      {langSwitch}
    </Row>
    <View style={{ padding: compact ? 16 : 20, gap: compact ? 8 : 12, borderRadius: 20, backgroundColor: c.charcoal }}>
      <Row style={{ flexWrap: 'wrap' }}>
        <Label size={13} color="#E4F0E4">{am ? 'ከ' + lessons.length + ' ውስጥ ' + count + ' ተጠናቋል' : count + ' of ' + lessons.length + ' complete'}</Label>
        <View accessibilityRole="progressbar" accessibilityLabel={am ? 'የትምህርት ሂደት' : 'Course completion'} accessibilityValue={{ min: 0, max: lessons.length, now: count }}
          style={{ flexGrow: 1, minWidth: 60, height: 6, borderRadius: 4, backgroundColor: '#525D54', overflow: 'hidden' }}>
          <View style={{ height: 6, width: `${count / lessons.length * 100}%`, backgroundColor: c.mint }} />
        </View>
      </Row>
      <View style={{ gap: 4 }}>
        <Label bold size={13} color="#C8F169">{next
          ? seasonLabel + ' ' + currentSeason.season + ' · ' + lessonLabel + ' ' + numberOf(next) + ' · ' + duration(next)
          : am ? 'ሁሉንም ዙሮች አጠናቀዋል!' : 'All seasons complete!'}</Label>
        <Label size={compact ? 18 : 22} bold color="white">{next ? title(nextLesson)
          : am ? 'ሁሉንም ' + lessons.length + ' ትምህርቶች ጨርሰዋል።' : 'You finished all ' + lessons.length + ' lessons.'}</Label>
        {starting && <Label size={14} color="#E4F0E4">{am ? 'እያንዳንዱ ሰው ለክፍያ የሚፈልገውን ምንዛሬ ይምረጡ።' : 'Match each person’s payment to the currency they need.'}</Label>}
      </View>
      {ready && <LessonButton label={continueLabel} onPress={() => openLesson(nextLesson)} />}
      {!next && ready && !storageError && !store.error && !store.saving && <CourseCertificate completed={completed} am={am} />}
      {nextGate && <Label color="#E4F0E4" size={13}>{rewardStatus(nextGate)}</Label>}
      {supportsSeasonAds && starting && <Label color="#E4F0E4" size={13}>{am ? 'የመጀመሪያዎቹ 10 ትምህርቶች ያለ ማስታወቂያ ይቀርባሉ። ከዚያ በኋላ እያንዳንዱን ዙር ለመክፈት ሁለት የቪዲዮ ማስታወቂያዎችን ይመልከቱ።' : 'The first 10 lessons are ad-free. Two video ads unlock each new season.'}</Label>}
    </View>
    <LessonStatus language={lang} store={store} />
    {ready && review && <Pressable accessibilityRole="link" onPress={() => openPractice(review)} style={{ padding: 16, borderRadius: 18, backgroundColor: '#E4F3E7', gap: 6 }}>
      <Label bold color="#175337">{(am ? 'አጭር ክለሳ · ' : 'Quick review · ') + title(review)}</Label>
      <Label color={c.ink}>{am ? 'በመጀመሪያ ሙከራ ያመለጠዎትን እንደገና ይለማመዱ። ውጤትዎ አይቀየርም።' : 'This took more than one try. Practice it again without changing your score.'}</Label>
    </Pressable>}
    <Row style={{ flexWrap: 'wrap', flexDirection: direction }}>
      <Pressable accessibilityRole="button" accessibilityLabel={libraryLabel}
        onPress={() => { setSearch(''); setFilter('all'); setLimit(libraryBatch); setLibraryVisible(true); }}
        style={{ minHeight: 48, justifyContent: 'center' }}>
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
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={chapter ? chooseChapter : chooseSeason}
        accessibilityHint={(chapter ? chapterTitle(chapter) : seasonLabel + ' ' + season.season) + ' · ' + doneCount + '/' + entries.length}
        onPress={() => setPicker(chapter ? 'chapters' : 'seasons')}
        style={{ borderRadius: 18, padding: 16, gap: 8, backgroundColor: chapter?.color ?? '#E0EDDC' }}>
        <Row style={{ flexDirection: direction }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Label bold size={19} color={c.ink}>{chapter ? chapterTitle(chapter) : seasonLabel + ' ' + season.season}</Label>
            <Label color="#415248">{chapter ? chapterLabel + ' ' + (lessonChapters.indexOf(chapter) + 1) : lessonRange(season)}</Label>
          </View>
          <Label bold color={c.ink}>{doneCount}/{entries.length}</Label>
          <Icon name="chevron-down" color={c.ink} />
        </Row>
        <View style={{ flexDirection: direction, gap: 4 }}>
          {entries.map(item => <View key={item.id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: completed.includes(item.id) ? '#18754D' : '#B3C5B8' }} />)}
        </View>
      </Pressable>
      <Row style={{ flexDirection: direction, flexWrap: 'wrap' }}>
        <Label bold color={c.ink}>{am ? 'የትምህርት መንገድ' : 'Learning path'}</Label>
        <Pressable accessibilityRole="button" accessibilityLabel={chapter ? chooseSeason : chooseChapter}
          onPress={() => setPicker(chapter ? 'seasons' : 'chapters')}
          style={{ minHeight: 48, justifyContent: 'center' }}>
          <Label bold color="#24563B" style={{ textDecorationLine: 'underline' }}>{chapter ? am ? 'በዙር ይመልከቱ' : 'Browse by season' : am ? 'በምዕራፍ ይመልከቱ' : 'Browse by chapter'}</Label>
        </Pressable>
      </Row>
      <View>
      {entries.map((item, index) => {
        const current = item.id === next?.id;
        const done = completed.includes(item.id);
        const active = unlocked(item.id);
        const disabled = !active || !ready;
        const locked = !active || !!gateFor(item);
        const number = numberOf(item);
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={lessonLabel + ' ' + number + ' · ' + title(item) + '. ' + status(item) + '. ' + duration(item)}
          accessibilityState={{ disabled, selected: current }} disabled={disabled} onPress={() => openLesson(item)}
          style={({ pressed }) => ({ flexDirection: direction, minHeight: 86, alignItems: 'center', paddingHorizontal: 8, gap: 12, borderRadius: 16, backgroundColor: current ? '#EAF5D9' : 'transparent', opacity: pressed ? .7 : 1 })}>
          <View style={{ width: 48, alignSelf: 'stretch', alignItems: 'center' }}>
            <View style={{ width: 3, flex: 1, backgroundColor: !index ? 'transparent' : active ? '#5EAC8D' : '#D3DDD5' }} />
            <View style={{ width: 46, height: 46, justifyContent: 'center', alignItems: 'center', borderRadius: 23, backgroundColor: done ? '#C5F6DB' : active ? c.ink : '#E3E8E2' }}>
              {done ? <Icon name="checkmark" color="#155B46" /> : !locked ? <Label bold size={17} color="white">{number}</Label> : <Icon name="lock-closed-outline" color={active ? 'white' : '#526154'} />}
            </View>
            <View style={{ width: 3, flex: 1, backgroundColor: index === entries.length - 1 ? 'transparent' : done ? '#5EAC8D' : '#D3DDD5' }} />
          </View>
          <View style={{ flex: 1, gap: 4, paddingVertical: 14 }}>
            <Label size={13} color="#48544A">{lessonLabel + ' ' + number + ' · ' + duration(item)}</Label>
            <Label bold size={17} color={active ? c.ink : '#536057'}>{title(item)}</Label>
            {active && <Label size={13} color="#23563E">{status(item)}</Label>}
          </View>
          {bookmarks.includes(item.id) && <Icon name="bookmark" color="#285338" />}
        </Pressable>;
      })}
      </View>
    </View>
    <Label size={13} color="#515D53">{am ? 'ሂደትዎ በዚህ መሣሪያ ይቀመጣል። ገንዘቡ ለልምምድ ብቻ ነው። የአማርኛ ትርጉሙ ረቂቅ ነው፣ የቋንቋ ባለሙያ ግምገማ ይጠብቃል።' : 'Your progress stays on this device. All examples use virtual funds. The Amharic translation is a draft awaiting fluent review.'}</Label>

    <Sheet visible={!!picker} title={picker === 'chapters' ? chooseChapter : chooseSeason} closeLabel={closeLabel} onClose={() => setPicker(undefined)}>
      {picker === 'seasons' && lessonSeasons.map(group => {
        const selected = !chapter && group === season;
        const done = completedIn(group.lessons);
        const gate = gateFor(group.lessons[0]);
        const current = next && group === currentSeason;
        const state = done === group.lessons.length ? am ? 'ተጠናቋል' : 'Completed'
          : !ready ? am ? 'በመጫን ላይ…' : 'Loading…'
          : gate ? gate.eligible ? rewardStatus(gate) : am ? 'የተቆለፈ' : 'Locked'
          : current ? am ? 'ያሉበት ዙር' : 'Current season'
          : done || supportsSeasonAds ? am ? 'የተከፈተ' : 'Unlocked'
          : am ? 'የሚቀጥል' : 'Upcoming';
        return <Pressable key={group.season} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={seasonLabel + ' ' + group.season + ' · ' + lessonRange(group) + ' · ' + done + '/' + group.lessons.length + ' · ' + state}
          onPress={() => { setSelection({ season: group.season }); setPicker(undefined); }}
          style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: selected ? c.ink : c.line, backgroundColor: selected ? '#EAF5D9' : 'white' }}>
          <Row style={{ flexDirection: direction }}>
            <Icon name={done === group.lessons.length ? 'checkmark-circle' : gate ? 'lock-closed-outline' : current ? 'play-circle-outline' : 'list-outline'} color="#285338" />
            <View style={{ flex: 1, gap: 4 }}>
              <Label bold size={17}>{seasonLabel + ' ' + group.season}</Label>
              <Label size={13} color="#48544A">{lessonRange(group) + ' · ' + state}</Label>
            </View>
            <Label bold>{done}/{group.lessons.length}</Label>
          </Row>
        </Pressable>;
      })}
      {picker === 'chapters' && lessonChapters.map((item, index) => {
        const done = item.lessonIds.filter(id => completed.includes(id)).length;
        return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item === chapter }}
          onPress={() => { setSelection({ chapter: item.id }); setPicker(undefined); }}
          style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: item === chapter ? c.ink : c.line, backgroundColor: item.color, gap: 4 }}>
          <Label size={13}>{chapterLabel + ' ' + (index + 1) + ' · ' + done + '/' + item.lessonIds.length}</Label><Label size={17} bold>{chapterTitle(item)}</Label>
        </Pressable>;
      })}
    </Sheet>

    <Sheet visible={libraryVisible} title={libraryLabel} closeLabel={closeLabel} onClose={() => setLibraryVisible(false)}>
      <TextInput accessibilityLabel={am ? 'ትምህርቶች ይፈልጉ' : 'Search lessons'} value={search}
        onChangeText={text => { setSearch(text); setLimit(libraryBatch); }}
        placeholder={am ? 'ርዕስ ወይም ቁጥር ይፈልጉ' : 'Search by topic or number'} placeholderTextColor="#56615A"
        style={{ minHeight: 50, padding: 12, fontSize: 16, borderWidth: 1, borderColor: '#92A199', borderRadius: 14, color: c.ink, fontFamily: am ? fonts.ethiopic : fonts.medium }} />
      <Row style={{ flexWrap: 'wrap', flexDirection: direction }}>
        {filters.map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: filter === key }}
          onPress={() => { setFilter(key); setLimit(libraryBatch); }} style={{ minHeight: 48, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', flexGrow: 1,
            backgroundColor: filter === key ? c.ink : '#EDF1EA', borderRadius: 16 }}>
          <Label bold color={filter === key ? 'white' : c.ink}>{label}</Label>
        </Pressable>)}
      </Row>
      <LessonStatus language={lang} store={store} />
      {filter === 'missed' && ready && <Label color="#48544A">{am ? 'በመጀመሪያ ሙከራዎ የተሳሳቱባቸውን ትምህርቶች እዚህ ይከልሱ።' : 'Review lessons you missed on the first try. Practice leaves your score unchanged.'}</Label>}
      {ready && !filtered.length && <Label>{!query && filter === 'saved'
        ? am ? 'ትምህርት ይክፈቱና ለማስቀመጥ የእልባቱን ምልክት ይንኩ።' : 'Tap the bookmark in a lesson to save it here.'
        : !query && filter === 'missed' ? am ? 'እስካሁን የተሳሳቱበት ትምህርት የለም።' : 'No missed answers yet.'
        : am ? 'የሚዛመድ ትምህርት የለም። ሌላ ቃል ይሞክሩ።' : 'No lessons match. Try another search.'}</Label>}
      {filtered.slice(0, limit).map(item => {
        const gate = gateFor(item);
        const canPractice = !gate || gate.eligible;
        return <View key={item.id} style={{ paddingBottom: 8, borderBottomWidth: 1, borderColor: c.line }}>
          <Pressable disabled={!ready || !unlocked(item.id)} accessibilityRole="button" accessibilityState={{ disabled: !ready || !unlocked(item.id) }} onPress={() => openLesson(item)} style={{ minHeight: 52, gap: 4 }}>
            <Label bold>{numberOf(item) + '. ' + title(item)}</Label><Label size={13} color="#515D53">{status(item)}</Label>
          </Pressable>
          {canPractice && <Pressable accessibilityRole="link" disabled={!ready} accessibilityState={{ disabled: !ready }}
            accessibilityLabel={(am ? 'ያለ ውጤት ይለማመዱ · ' : 'Practice without credit · ') + title(item)}
            accessibilityHint={gate ? (am ? 'መጀመሪያ ዙሩን ይክፈቱ። ' : 'Unlock the season first. ') + rewardStatus(gate) : undefined}
            onPress={() => openPractice(item)} style={{ minHeight: 48, justifyContent: 'center', opacity: ready ? 1 : 0.5 }}>
            <Label bold color="#24563B">{gate ? am ? 'ለመለማመድ ዙሩን ይክፈቱ' : 'Unlock season to practice' : am ? 'ያለ ውጤት ይለማመዱ' : 'Practice without credit'}</Label>
          </Pressable>}
        </View>;
      })}
      {filtered.length > limit && <LessonButton
        label={(am ? 'ተጨማሪ ትምህርቶችን ያሳዩ' : 'Show more lessons') + ' · ' + limit + '/' + filtered.length}
        onPress={() => setLimit(value => value + libraryBatch)} />}
    </Sheet>

    {offer && <LessonSeasonUnlock key={offer.season} offer={offer} language={lang}
      onClose={() => setOffer(undefined)} onStart={() => offer.practice ? openPractice(lessons[offer.practice - 1]) : openLesson(lessons[offer.first - 1])} />}
    <Sheet visible={!!lesson} scrollKey={lesson?.id} title={lessonLabel + ' ' + (lesson ? numberOf(lesson) : '') + ' / ' + lessons.length} closeLabel={closeLabel} onClose={closeLesson}>
      {lesson && <>
        <Row style={{ flexWrap: 'wrap' }}>
          {langSwitch}
          <Pressable accessibilityRole="button" accessibilityLabel={bookmarks.includes(lesson.id) ? am ? 'ከተቀመጡ ትምህርቶች ያስወግዱ' : 'Unsave lesson' : am ? 'ትምህርቱን ያስቀምጡ' : 'Save lesson'}
            onPress={() => toggle('bookmarks', lesson.id)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={bookmarks.includes(lesson.id) ? 'bookmark' : 'bookmark-outline'} color={c.ink} />
          </Pressable>
        </Row>
        <LessonActivity lesson={lesson} mode="course" review={reviewing} language={lang} finishLabel={finishLabel} onFinish={finishLesson} />
        {numberOf(lesson) <= 3 && canFinish(lesson.id, store.value.course[lesson.id]) && <View style={{ backgroundColor: '#EAF5D9', padding: 16, borderRadius: 16, gap: 8 }}>
          <Label bold>{am ? 'የተማሩትን ይሞክሩ' : 'Put it into practice'}</Label>
          <Label size={14}>{am
            ? 'በተለየ የልምምድ ሂሳብ ግብይት ከፍተው ይዝጉ። መልስዎ ተጠብቆ ይቆያል።'
            : 'Open and close a guided trade with separate virtual funds. You can return to this answer.'}</Label>
          <Pressable accessibilityRole="button" accessibilityLabel={am ? 'በመመሪያ ግብይት ይለማመዱ' : 'Try the guided trade'}
            onPress={() => { closeLesson(); router.push('/walkthrough'); }}
            style={{ minHeight: 48, flexDirection: direction, gap: 8, alignItems: 'center' }}>
            <Icon name="school-outline" color="#175337" />
            <Label bold color="#175337" style={{ flex: 1 }}>{am ? 'በመመሪያ ግብይት ይለማመዱ' : 'Try the guided trade'}</Label>
          </Pressable>
        </View>}
      </>}
    </Sheet>
  </ReferenceScreen>;
}
