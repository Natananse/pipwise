import { lessonSeasons } from './lessonAttempts';
import { dayOf } from './practiceLog';
import type { Wallet } from './simulator';

/** Honor non-contiguous legacy completions, including the last three-lesson season. */
export function courseTotals(completed: readonly string[], wallet: Wallet) {
  const done = new Set(completed);
  const counts = lessonSeasons.map(group => group.lessons.filter(lesson => done.has(lesson.id)).length);
  return {
    lessons: counts.reduce((sum, count) => sum + count, 0),
    seasons: counts.filter((count, i) => count === lessonSeasons[i].lessons.length).length,
    firstSeason: counts[0] === lessonSeasons[0].lessons.length,
    trades: wallet.positions.length + wallet.history.length,
  };
}

export function recentPractice(days: readonly string[], now: Date) {
  const active = new Set(days);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setUTCDate(now.getUTCDate() - 6 + index);
    const day = dayOf(date);
    return { day, active: active.has(day) };
  });
}
