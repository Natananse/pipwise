import React, { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppButton, Label, LoadingState } from '../components/design';
import { ReferenceScreen } from '../components/reference';
import { useLearnerRecord } from '../lib/learnerRecords';
import { emptyPractice, startPuzzle, validPractice } from '../lib/practiceLog';
import { puzzleByCode } from '../lib/puzzles';
import { clearCode } from '../lib/pendingPuzzle';
import { hasCompleteOnboardingAnswers } from '../lib/onboarding';
import { CURRENT_ONBOARDING_VERSION, useWorkspace } from '../lib/workspace';
import { useSession } from '../lib/session';

export default function OpenPuzzle() {
  const { code } = useLocalSearchParams<{code?:string}>();
  const puzzle = typeof code === 'string' ? puzzleByCode(code) : undefined;
  const { ready, error, retry, update } = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const { loaded, initializationError, preferences, onboardingVersion } = useWorkspace();
  const session = useSession();
  const setupComplete = onboardingVersion >= CURRENT_ONBOARDING_VERSION && hasCompleteOnboardingAnswers(preferences);
  const allowed = loaded && !initializationError && setupComplete && session.ready && session.onboarded && !!(session.demo || session.session) && !session.passwordRecovery && !session.onboardingPreviewActive;
  useEffect(() => {
    if (!puzzle || !allowed || !ready || error) return;
    update(old => startPuzzle(old, puzzle));
    let active = true;
    void clearCode(puzzle.id).then(() => {
      if (active) router.replace({ pathname: '/(tabs)/analyse', params: { open: puzzle.id } });
    });
    return () => { active = false; };
  }, [allowed, ready, error, puzzle, update]);
  if (allowed && (!puzzle || error)) return <ReferenceScreen>
    <Label>{error || 'Unknown challenge. Check the code in Analyse.'}</Label>
    <AppButton label={error ? 'Retry' : 'Open Analyse'} onPress={error ? retry : () => router.replace('/analyse')} />
  </ReferenceScreen>;
  return <LoadingState />;
}
