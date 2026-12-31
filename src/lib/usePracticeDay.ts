import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { dayOf, nextDay } from './practiceLog';

/** Daily challenges use UTC. Recheck on focus/resume without polling hidden tabs. */
export function usePracticeDay() {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      if (AppState.currentState !== 'active') return;
      const current = new Date();
      setNow(old => dayOf(old) === dayOf(current) ? old : current);
      timer = setTimeout(refresh, nextDay(current).getTime() - current.getTime());
    };
    const subscription = AppState.addEventListener('change', refresh);
    refresh();
    return () => { clearTimeout(timer); subscription.remove(); };
  }, []));
  return now;
}
