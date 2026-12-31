import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppButton, Label } from '../components/design';
import { ReferenceCard } from '../components/reference';
import { useLearnerRecord } from '../lib/learnerRecords';
import { showBonusAd, supportsLearningAds } from './learningAds';

// Both fields stay in the learner's local record. The first Learn session
// stays ad-free across tab switches, remounts and account changes.
const launch = Date.now();
const initial = { firstVisit: 0, earned: false };
function valid(value: typeof initial) {
  return Number.isSafeInteger(value?.firstVisit) && value.firstVisit > 0 && typeof value.earned === 'boolean';
}

export function useLearningBonus(active: boolean) {
  const { value, ready, error, update, retry } = useLearnerRecord('learning-bonus.v1', initial, valid);
  useEffect(() => {
    if (active && supportsLearningAds && ready && !error && !value.firstVisit) {
      update(previous => previous.firstVisit ? previous : { ...previous, firstVisit: launch });
    }
  }, [active, ready, error, value.firstVisit, update]);
  return {
    eligible: supportsLearningAds && ready && !error && !!value.firstVisit && value.firstVisit !== launch,
    earned: ready && value.earned,
    grant: () => update(previous => previous.earned ? previous : { ...previous, earned: true }, { confirmSave: true }),
    error, retry,
  };
}

export function LessonBonus({ am, bonus, dismiss }: {
  am: boolean;
  bonus: ReturnType<typeof useLearningBonus>;
  dismiss: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [answer, setAnswer] = useState<number>();
  const request = useRef<AbortController | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      request.current?.abort();
    };
  }, []);
  const close = () => {
    active.current = false;
    request.current?.abort();
    dismiss();
  };
  const watch = async () => {
    if (!active.current || request.current || bonus.earned || !bonus.eligible) return;
    const owner = new AbortController();
    request.current = owner;
    setPending(true);
    setFailed(false);
    const result = await showBonusAd(bonus.grant, owner.signal);
    if (owner.signal.aborted || !active.current) return;
    request.current = null;
    setPending(false);
    if (result === 'closed') close();
    else if (result !== 'earned') setFailed(true);
  };
  return <ReferenceCard>
    <Label bold size={17}>{am ? 'ተጨማሪ ልምምድ · የግብይት ክፍያ' : 'Bonus practice · Trading fees'}</Label>
    {bonus.earned ? <>
      <Label>{am
        ? 'በ$50 ገዝተው በ$53 ሸጡ። ለግዢና ለሽያጭ ለእያንዳንዱ $2 ከፈሉ። የመጨረሻው ውጤት ስንት ነው?'
        : 'You buy at $50 and sell at $53. Each order costs $2. What is your result after fees?'}</Label>
      <View style={{ gap: 8, flexDirection: 'row', flexWrap: 'wrap' }}>
        {[-1, 1, 3].map(amount => <View key={amount} style={{ flexGrow: 1, minWidth: 72 }}>
          <AppButton label={(amount < 0 ? '−$' : '+$') + Math.abs(amount)} variant="secondary" onPress={() => setAnswer(amount)} />
        </View>)}
      </View>
      {answer !== undefined && <Label bold>{(answer === -1 ? am ? 'ትክክል። ' : 'Correct. ' : am ? 'እንደገና ይመልከቱ። ' : 'Look at both fees. ') +
        (am ? 'የ$3 ጭማሪው የ$4 ጠቅላላ ክፍያውን አይሸፍንም። ውጤቱ −$1 ነው።' : 'The $3 gain covers only part of the $4 in fees. The result is −$1.')}</Label>}
      {!!bonus.error && <>
        <Label>{am ? 'ልምምዱ በዚህ መሣሪያ ላይ አልተቀመጠም።' : 'This bonus has not been saved on this device.'}</Label>
        <AppButton label={am ? 'እንደገና ያስቀምጡ' : 'Retry saving'} variant="secondary" onPress={bonus.retry} />
      </>}
      <AppButton label={am ? 'ጨርስ' : 'Done'} variant="secondary" onPress={close} />
    </> : <>
      <Label>{am
        ? 'ከክፍያ በኋላ የሚቀረውን ለማስላት አንድ ተጨማሪ ልምምድ ያግኙ። አንድ ማስታወቂያ እስከ መጨረሻው ይመልከቱ። ሁሉም ትምህርቶች ነጻ ናቸው።'
        : 'Watch one ad to the end to unlock an extra problem about calculating profit after fees. All lessons stay free either way.'}</Label>
      {failed && <Label>{am ? 'ማስታወቂያ አልተገኘም። ትምህርቱን መቀጠል ይችላሉ።' : 'Ad unavailable. You can continue learning or try again.'}</Label>}
      <View style={{ gap: 8, flexDirection: 'row', flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexBasis: 125 }}><AppButton label={am ? 'ማስታወቂያ ይመልከቱ' : 'Watch ad'} variant="secondary" busy={pending} onPress={watch} /></View>
        <View style={{ flexGrow: 1, flexBasis: 125 }}><AppButton label={am ? 'አይ፣ አመሰግናለሁ' : 'No thanks'} variant="secondary" onPress={close} /></View>
      </View>
    </>}
  </ReferenceCard>;
}
