import type { PracticeLog } from './practiceLog';
import { puzzleByCode } from './puzzles';
import type { Position } from './simulator';

// Match Progress's UTC day boundary. Count a day once even if the learner
// practised in several places. No journal text or wallet amounts enter the report.
export function weeklyActivity(log: PracticeLog, lessonDays: readonly string[] | undefined, history: readonly Pick<Position, 'journal'>[], now: Date) {
  const utcDay = (time: number) => Math.floor(time / 86_400_000);
  const today = utcDay(now.getTime());
  const activity = Array.from({ length: 14 }, () => ({ active: false, lesson: false, answered: 0, correct: 0, reviews: 0 }));
  function findDay(when: string) {
    const date = Date.parse(when);
    if (!Number.isFinite(date)) return;
    return activity[13 - (today - utcDay(date))];
  }
  for (const date of lessonDays ?? []) {
    const day = findDay(date);
    if (day) { day.active = true; day.lesson = true; }
  }
  for (const { journal } of history) {
    if (!journal || journal.answer === 'skip') continue;
    const day = findDay(journal.reviewedAt);
    if (day) { day.active = true; day.reviews++; }
  }
  let lastMiss: { key: string; when: number } | undefined;
  for (const [key, attempt] of Object.entries(log.attempts)) {
    if (!attempt.first || !attempt.answered) continue;
    const day = findDay(attempt.answered);
    if (!day) continue;
    const puzzle = puzzleByCode(attempt.id);
    if (!puzzle) continue;
    day.active = true;
    day.answered++;
    if (attempt.first === puzzle.correct) day.correct++;
    else if (attempt.choice !== puzzle.correct) {
      const when = Date.parse(attempt.answered);
      if (!lastMiss || lastMiss.when < when) lastMiss = { key, when };
    }
  }
  return { activity, reviewKey: lastMiss?.key };
}

export function weeklyInsights(...source: Parameters<typeof weeklyActivity>) {
  const { activity, reviewKey } = weeklyActivity(...source);
  const summarize = (days: typeof activity) => ({
    active: days.filter(day => day.active).length,
    answered: days.reduce((sum, day) => sum + day.answered, 0),
    correct: days.reduce((sum, day) => sum + day.correct, 0),
    reviews: days.reduce((sum, day) => sum + day.reviews, 0),
  });
  return {
    previous: summarize(activity.slice(0, 7)),
    current: summarize(activity.slice(7)),
    reviewKey,
  };
}
