import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { getCoachStatus, hasCoachEndpoint, reviewTrade, tradeReviewPayload, type CoachStatus } from '../lib/chartCoachClient';
import { useSession } from '../lib/session';
import { withStartupTimeout } from '../lib/startupTasks';
import { studyPrompt, type StudyTopic, type TradeCopy, type TradeFacts } from '../lib/tradeCoach';
import { AppButton, Label } from './design';
import { CoachReport } from './CoachReport';

/** The connected review receives only the two categorical facts. The device
 * computes an answer on demand, without including it in the request. */
type CoachProps = { facts: TradeFacts; am?: boolean; answerFor?: (topic: StudyTopic) => string };
export function TradeCoach(props: CoachProps) {
  const { session } = useSession();
  const id = session?.user.id;
  if (!id || !hasCoachEndpoint()) return null;
  return <ConnectedQuestion key={JSON.stringify([id, props.facts.side, props.facts.result])} {...props} id={id} />;
}

function ConnectedQuestion({ facts, am = false, answerFor, id }: CoachProps & { id: string }) {
  const [service, setService] = useState<CoachStatus | null>(null);
  const [copy, setCopy] = useState<TradeCopy | null>(null);
  const [reveal, setReveal] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const offer = useRef<CoachStatus | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      offer.current = null;
      active.current?.abort();
      active.current = null;
    };
  }, []);
  const run = async (consent: boolean) => {
    if (!mounted.current || active.current || (consent && (!service || offer.current !== service))) return;
    offer.current = null;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setNotice('');
    const unavailable = am ? 'የAI አገልግሎት አልተገኘም። ከላይ ያለውን ማብራሪያ ያለ በይነመረብ ያንብቡ።' : 'AI review unavailable. Keep using the explanation above offline.';
    try {
      if (!consent) {
        const status = await withStartupTimeout(getCoachStatus(request.signal), unavailable, 8000);
        if (request.signal.aborted) return;
        if (!status.available || !status.supportsTradeReview || status.provider !== 'openai' || status.requiresSubscription !== false) setNotice(unavailable);
        else {
          // A cached status object may be reused. Each preview is one new invitation.
          offer.current = { ...status };
          setService(offer.current);
        }
      } else if (service) {
        const result = await withStartupTimeout(reviewTrade(facts, service, consent, request.signal, id), unavailable, 75000);
        if (request.signal.aborted) return;
        if (!studyPrompt(facts, result, am)) throw new Error(unavailable);
        setCopy(result);
      }
    } catch {
      if (!request.signal.aborted) {
        setService(null);
        setNotice(consent ? (am ? 'የተረጋገጠ ምላሽ አልተገኘም። ግንኙነቱ ተቋርጦ ወይም የጥያቄ ገደቡ ሞልቶ ሊሆን ይችላል። የስልክዎ ማብራሪያ አልተለወጠም።' : 'AI could not return a verified reply. The service may be offline or at its review limit. Your local explanation is unchanged.') : unavailable);
      }
    } finally {
      request.abort();
      if (active.current === request) { active.current = null; setBusy(false); }
    }
  };
  const prompt = copy && studyPrompt(facts, copy, am);
  return <View style={{ gap: 12 }}>
    {prompt ? <>
      <Label bold>{am ? 'የልምምድ ጥያቄ · OpenAI' : 'Learning question · OpenAI'}</Label>
      <Label>{prompt.summary}</Label>
      <Label>{prompt.question}</Label>
      {answerFor && <AppButton compact variant="secondary" label={reveal ? (am ? 'መልሱን ደብቅ' : 'Hide answer') : (am ? 'በእኔ ቁጥሮች አስላ' : 'Check with my numbers')} onPress={() => setReveal(!reveal)} />}
      {answerFor && reveal && <View accessibilityLiveRegion="polite">
        <Label bold size={13}>{am ? 'በዚህ መሣሪያ ላይ የተሰላ' : 'Calculated on this device'}</Label>
        <Label>{answerFor(prompt.topic)}</Label>
      </View>}
      <CoachReport key={id} accountId={id} surface="Trade explanation" />
    </> : service ? <>
      <Label bold>{am ? 'አማራጭ የልምምድ ጥያቄ · OpenAI' : 'Optional learning question from OpenAI'}</Label>
      <Label muted size={13}>{am ? 'PipWise መለያዎንና የጥያቄ ገደብዎን ያረጋግጣል። ወደ OpenAI የሚላከው የግብይቱ አቅጣጫና የውጤቱ ዓይነት ብቻ ነው። ማስታወሻ፣ ዋጋ፣ መጠንና ምስል አይላኩም።' : 'PipWise checks your account and usage limit. Only the side and outcome category go to OpenAI. This request excludes notes, prices, amounts and images.'}</Label>
      <Label bold size={12}>{am ? 'የሚላከው መረጃ' : 'Exact request body'}</Label>
      <Label size={12}>{JSON.stringify(tradeReviewPayload(facts, service), null, 2)}</Label>
      <Label muted size={13}>{am ? `በወር (UTC) ${service.monthlyLimit} ሙከራዎችን ከገበታ አሰልጣኙ ጋር ይጋራሉ። ያልተሳካ ሙከራም ሊቆጠር ይችላል። የOpenAI የመረጃ ማቆያ ደንቦች ይሠራሉ።` : `You share ${service.monthlyLimit} attempts per UTC month with Chart Coach. Failed attempts may count. The provider’s retention terms apply.`}</Label>
      <AppButton label={am ? 'እስማማለሁ · አንድ ጊዜ ወደ OpenAI ላክ' : 'I agree · Send once to OpenAI'} busy={busy} onPress={() => run(true)} />
      <AppButton label={am ? 'ሳልልክ ልቀጥል' : 'Keep this offline'} variant="secondary" disabled={busy} onPress={() => { offer.current = null; setService(null); }} />
    </> : <>
      {!!notice && <Label muted>{notice}</Label>}
      <AppButton variant="secondary" compact busy={busy} label={am ? 'የAI አገልግሎት መኖሩን አረጋግጥ' : 'Check AI availability'} onPress={() => run(false)} />
    </>}
  </View>;
}
