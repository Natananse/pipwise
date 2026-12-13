import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { createFeedbackReportId, feedbackAlreadyDelivered, feedbackPayload, type FeedbackPayload } from '../lib/feedback';
import { submitFeedback } from '../lib/feedbackClient';
import { withStartupTimeout } from '../lib/startupTasks';
import { useWorkspace } from '../lib/workspace';
import { AppButton, AppInput, Chip, ErrorState, Label, Sheet } from './design';

const reasons = ['Unsafe or offensive', 'Misleading', 'Privacy concern', 'Other'];
const unconfirmed = 'Delivery could not be confirmed. Check your connection and try again.';

// Never take the AI answer, prompt, image, journal or trade as an input.
export function CoachReport({ surface, accountId }: {
  surface: 'Chart photo' | 'Trade explanation';
  accountId: string;
}) {
  const { language } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [rating, setRating] = useState(0);
  const [detail, setDetail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const active = useRef<AbortController | null>(null);
  const pending = useRef<FeedbackPayload | null>(null);
  useEffect(() => () => { active.current?.abort(); }, []);

  const close = () => {
    if (active.current) {
      active.current.abort();
      active.current = null;
      setBusy(false);
      // The server may have accepted the report before the response arrived.
      // Keep its ID so a retry of the same draft is safe.
      setError('Delivery could not be confirmed. You can retry this report safely.');
    }
    setOpen(false);
  };

  const send = async () => {
    if (active.current || !rating || !reason || sent || !open) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setError('');
    try {
      const message = `[AI report · ${surface}] ${reason}\n${detail.trim()}`.trim();
      let payload = pending.current;
      if (!payload || payload.user_id !== accountId || payload.rating !== rating || payload.message !== message) {
        payload = feedbackPayload({ rating, category: 'other', message }, accountId, createFeedbackReportId(), {
          appVersion: Constants.expoConfig?.version ?? 'unknown', platform: Platform.OS, language,
        });
        pending.current = payload;
      }
      const result = await withStartupTimeout(submitFeedback(payload, request.signal), unconfirmed, 15000);
      if (result.error && !feedbackAlreadyDelivered(result.error)) throw result.error;
      if (!request.signal.aborted) {
        pending.current = null;
        setDetail('');
        setSent(true);
        setOpen(false);
      }
    } catch {
      if (!request.signal.aborted) setError(unconfirmed);
    } finally {
      if (active.current === request) {
        if (!request.signal.aborted) setBusy(false);
        active.current = null;
      }
      request.abort();
    }
  };

  if (sent) return <View accessibilityLiveRegion="polite"><Label bold>Report sent privately to PipWise.</Label></View>;
  return <>
    <AppButton label="Report AI response" variant="secondary" icon="flag-outline" onPress={() => setOpen(true)} />
    {open && <Sheet visible title="Report AI response" onClose={close}>
      <Label bold>What was wrong with this response?</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {reasons.map(value => <Chip key={value} label={value} selected={reason === value} onPress={() => { if (!busy) setReason(value); }} />)}
      </View>
      <Label bold>Rate the response from 1 (poor) to 5 (excellent)</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[1, 2, 3, 4, 5].map(value => <Chip key={value} label={String(value)} selected={rating === value} onPress={() => { if (!busy) setRating(value); }} />)}
      </View>
      <AppInput label="Details (optional)" multiline maxLength={1500} value={detail} onChangeText={setDetail} editable={!busy}
        placeholder="Describe the issue without personal information." />
      <Label muted size={13}>PipWise receives your account ID, feature ({surface}), reason, rating, any details you type, app version, platform and language. The report does not attach your prompt, image, trades, journal or the AI reply.</Label>
      {!!error && <ErrorState message={error} />}
      <AppButton label="Send private report" disabled={!rating || !reason} busy={busy} onPress={send} />
      <AppButton label={busy ? 'Stop waiting' : 'Cancel'} variant="ghost" onPress={close} />
    </Sheet>}
  </>;
}
