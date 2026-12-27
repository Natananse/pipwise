import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { showSeasonAd, type SeasonAdResult } from '../ads/seasonAd';
import { grantSeasonReward, type SeasonGate } from '../lib/lessonAttempts';
import type { CourseLanguage } from '../lib/lessonExercises';
import { useLessonProgress } from '../lib/lessonProgress';
import { useWorkspace } from '../lib/workspace';
import { AppButton, Icon, Label, Row, Sheet } from './design';
import { LessonButton, LessonStatus } from './LessonActivity';

type Props = {
  offer: SeasonGate & { practice?: number };
  language: CourseLanguage;
  onStart: () => void;
  onClose: () => void;
};

export function LessonSeasonUnlock({ offer, language, onStart, onClose }: Props) {
  const { season, first, last } = offer;
  const { completed } = useWorkspace();
  const store = useLessonProgress();
  const earned = store.value.seasonRewards?.[season] ?? 0;
  const unlocked = earned === 2;
  const am = language === 'am';
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SeasonAdResult>();
  const pending = useRef<AbortController | null>(null);
  const dismissed = useRef(false);
  const canWatch = !loading && !unlocked && offer.eligible && store.ready && !store.error && !store.saving;
  const cancel = () => {
    // Also invalidate press events queued before Android Back or Not now.
    dismissed.current = true;
    pending.current?.abort();
  };
  useEffect(() => {
    dismissed.current = false;
    return cancel;
  }, []);

  const close = () => {
    cancel();
    onClose();
  };
  const watch = async () => {
    if (dismissed.current || pending.current || !canWatch) return;
    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    setResult(undefined);
    try {
      // Persist when Google grants the reward, even if the app closes before the end card.
      const outcome = await showSeasonAd(() => {
        store.update(previous => grantSeasonReward(previous, season, earned, completed), { confirmSave: true });
      }, request.signal);
      if (!request.signal.aborted) setResult(outcome);
    } catch {
      if (!request.signal.aborted) setResult('unavailable');
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setLoading(false);
    }
  };
  const title = am ? 'የትምህርት ዙር ' + season : 'Season ' + season;
  const range = (am ? 'ትምህርት ' : 'Lessons ') + first + '–' + last;
  const progress = earned + '/2 · ' + (am ? 'የተጠናቀቁ ቪዲዮዎች' : 'Videos completed');
  const watchLabel = am ? 'ከ2 ማስታወቂያዎች ' + (earned + 1) + 'ኛውን ይመልከቱ' : 'Watch ad ' + (earned + 1) + ' of 2';
  return <Sheet visible title={title} closeLabel={am ? 'ዝጋ' : 'Close'} onClose={close}>
    <View style={{ backgroundColor: '#202622', padding: 18, gap: 14, borderRadius: 20 }}>
      <Row>
        <Label color="#FFFFFF" bold size={20} style={{ flex: 1 }}>{range}</Label>
        <Icon name={unlocked ? 'lock-open-outline' : 'lock-closed-outline'} color="#C8F169" size={24} />
      </Row>
      <View accessibilityRole="progressbar" accessibilityLabel={progress} accessibilityValue={{ min: 0, max: 2, now: earned }}
        style={{ flexDirection: 'row', gap: 7 }}>
        {[1, 2].map(step => <View key={step} style={{ flex: 1, height: 7, borderRadius: 5, backgroundColor: step <= earned ? '#C8F169' : '#566258' }} />)}
      </View>
      <View accessibilityLiveRegion="polite">
        <Label color="#E4F0E4" bold>{unlocked ? (am ? '2/2 · ይህ ዙር ተከፍቷል።' : '2/2 · Season unlocked') : progress}</Label>
      </View>
    </View>
    <LessonStatus language={language} store={store} />
    {unlocked ? <LessonButton label={offer.practice
        ? am ? 'ትምህርት ' + offer.practice + ' ይለማመዱ' : 'Practice lesson ' + offer.practice
        : am ? 'ትምህርት ' + first + ' ይጀምሩ' : 'Start lesson ' + first} disabled={loading || store.saving} onPress={onStart} /> : <>
      <Label size={16}>{am
        ? 'ይህን ዙር ለመክፈት ሁለት የቪዲዮ ማስታወቂያዎችን እስከ መጨረሻ ይመልከቱ። እያንዳንዱን ሲጨርሱ ሂደትዎ በዚህ መሣሪያ ይቀመጣል።'
        : 'Finish two video ads to unlock this season. Each completed ad counts once, and your progress stays on this device.'}</Label>
      <Label muted>{am ? 'በኋላ መመለስ ይችላሉ። የተከፈቱትን ትምህርቶች መከለስና መለማመድ ይችላሉ።'
        : 'You can come back later. Your unlocked lessons and practice tools stay available.'}</Label>
      {!loading && result && result !== 'earned' && <View accessibilityRole="alert">
        <Label color="#913124">{result === 'busy'
          ? am ? 'አሁን የተከፈተውን ማስታወቂያ ወይም የግላዊነት ቅጽ ይዝጉና ደግመው ይሞክሩ።' : 'Close the current ad or privacy form before trying again.'
          : result === 'closed'
          ? am ? 'ማስታወቂያው አልተጠናቀቀም። ሂደትዎ አልተቀየረም።' : 'The ad ended early. Your progress hasn’t changed.'
          : am ? 'አሁን ማስታወቂያ የለም። የበይነመረብ ግንኙነትዎን ያረጋግጡና ቆይተው ይሞክሩ።' : 'No ad is available right now. Check your connection and try again later.'}</Label>
      </View>}
      <LessonButton label={loading ? am ? 'በመጫን ላይ…' : 'Loading ad…' : watchLabel}
        disabled={!canWatch} onPress={watch} />
      <AppButton label={am ? 'በኋላ' : 'Not now'} variant="secondary" onPress={close} />
    </>}
  </Sheet>;
}
