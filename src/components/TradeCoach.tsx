import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { getCoachStatus, hasCoachEndpoint, reviewTrade, tradeReviewPayload, type CoachStatus } from '../lib/chartCoachClient';
import { useSession } from '../lib/session';
import { withStartupTimeout } from '../lib/startupTasks';
import type { TradeCopy, TradeFacts } from '../lib/tradeCoach';
import { AppButton, Label } from './design';
import { CoachReport } from './CoachReport';

/** Only mounted inside an explicit local explanation. Nothing is sent on mount. */
export function TradeCoach({ facts }: { facts: TradeFacts }) {
  const { session } = useSession();
  const [service, setService] = useState<CoachStatus | null>(null);
  const [copy, setCopy] = useState<TradeCopy | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);
  if (!session || !hasCoachEndpoint()) return null;
  const run = async (consent: boolean) => {
    if (active.current || (consent && !service)) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setNotice('');
    const unavailable = 'AI review unavailable. Keep using the explanation above offline.';
    try {
      if (!consent) {
        const status = await withStartupTimeout(getCoachStatus(request.signal), unavailable, 8000);
        if (request.signal.aborted) return;
        if (!status.available || !status.supportsTradeReview || status.provider !== 'openai' || status.requiresSubscription !== false) setNotice(unavailable);
        else setService(status);
      } else if (service) {
        const result = await withStartupTimeout(reviewTrade(facts, service, consent, request.signal, session.user.id), unavailable, 75000);
        if (!request.signal.aborted) setCopy(result);
      }
    } catch {
      if (!request.signal.aborted) {
        setService(null);
        setNotice(consent ? 'AI could not return a verified reply. The service may be offline or at its review limit. Your local explanation is unchanged.' : unavailable);
      }
    } finally {
      request.abort();
      if (active.current === request) { active.current = null; setBusy(false); }
    }
  };
  return <View style={{ gap: 12 }}>
    {copy ? <>
      <Label bold>Learning question · OpenAI</Label>
      <Label>{copy.summary}</Label>
      <Label>{copy.question}</Label>
      <CoachReport key={session.user.id} accountId={session.user.id} surface="Trade explanation" />
    </> : service ? <>
      <Label bold>Optional rephrasing by OpenAI</Label>
      <Label muted size={13}>PipWise checks your account and usage limit. Only the side and outcome category go to OpenAI. Notes, prices, amounts and images stay here.</Label>
      <Label bold size={12}>Exact request body</Label>
      <Label size={12}>{JSON.stringify(tradeReviewPayload(facts, service), null, 2)}</Label>
      <Label muted size={13}>You share {service.monthlyLimit} attempts per UTC month with Chart Coach. Failed attempts may count. The provider’s retention terms apply.</Label>
      <AppButton label="I agree · Send once to OpenAI" busy={busy} onPress={() => run(true)} />
      <AppButton label="Keep this offline" variant="secondary" disabled={busy} onPress={() => setService(null)} />
    </> : <>
      {!!notice && <Label muted>{notice}</Label>}
      <AppButton variant="secondary" compact busy={busy} label="Check AI availability" onPress={() => run(false)} />
    </>}
  </View>;
}
