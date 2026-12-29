import { coursePath, getSeasonGate, lessonSeasons, suggestedReview, type LessonProgress } from './lessonAttempts';
import { exercises } from './lessonExercises';
import { lessons } from './lessons';
import { bestLearningStreak, dailyStatus, dayOf, type PracticeLog } from './practiceLog';
import { recentPractice } from './progressSummary';
import { puzzleByCode } from './puzzles';
import type { Position } from './simulator';
import type { Preferences } from './workspace';

// Thirty free puzzle prompts are also a route through the challenge for a
// learner who declines season ads. Never change the daily bank's UTC schedule.
const prompts = [
  ['DR11', 'PI11', 'OH11', 'TF11', 'WK11'],
  ['GP11', 'MA11', 'BD11', 'FD11', 'WT11'],
  ['AL11', 'CA11', 'EQ11', 'PW21', 'FC11'],
  ['SZ11', 'RM11', 'RR11', 'SL11', 'EX11'],
  ['DD11', 'WR81', 'PF11', 'EV11', 'SS11'],
  ['BI11', 'AM11', 'LK11', 'TF21', 'RV11'],
].flat();

export const targetDays = prompts.length;
export const weeklyGoal = 3;
export const dayXP = 5;
export const lessonXP = 10;

export function learningGoals(days: readonly string[], lessonCount: number, now: Date) {
  const today = dayOf(now);
  const recorded = [...new Set(days)].filter(day => day <= today && /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(day)) && dayOf(new Date(day)) === day).sort();
  const week = recentPractice(recorded, now);
  const active = week.filter(day => day.active).length;
  const done = Math.min(targetDays, recorded.length);
  return {
    week, active, done, today: recorded.at(-1) === today, days: recorded.length, best: bestLearningStreak(recorded),
    // No reward for P&L, order volume, ad impressions or repeat taps.
    xp: recorded.length * dayXP + lessonCount * lessonXP,
  };
}

type PlanSource = {
  completed: string[];
  course: LessonProgress;
  practice: PracticeLog;
  history: Position[];
  preferences?: Preferences;
  am: boolean;
  seasonAds: boolean;
  now: Date;
};
export type LearningAction =
  | { kind: 'daily' | 'journal' }
  | { kind: 'lesson' | 'review'; number: number }
  | { kind: 'puzzle'; code: string; topic: string };

/** A recommendation never marks a day complete. The answer or reflection
 * must land in its existing learner record. Skipped dates never reset progress.
 */
export function learningAction(plan: ReturnType<typeof learningGoals>, source: PlanSource): LearningAction {
  const { completed, course, practice, history, preferences, seasonAds, now } = source;
  const { unfinished } = dailyStatus(practice, now);
  if (unfinished || plan.today || plan.done === targetDays) return { kind: 'daily' };

  const available = (number: number) => !seasonAds || !getSeasonGate(course, number, completed);
  const review = suggestedReview(course);
  if (review) {
    const number = lessons.indexOf(review) + 1;
    if (available(number)) return { kind: 'review', number };
  }

  const next = coursePath(completed).next;
  const goal = preferences?.goal;
  const beginner = preferences?.experience === 'Complete beginner';
  const step = plan.done;
  if (next && (course.course[next.id] || beginner || goal === 'Learn financial markets' || step % 3 === 2)) {
    const number = lessons.indexOf(next) + 1;
    if (available(number)) return { kind: 'lesson', number };
  }
  if ((goal === 'Improve strategies' || step % 5 === 4) && history.some(trade => !trade.journal)) {
    return { kind: 'journal' };
  }
  const offset = goal === 'Understand market analysis' ? 2
    : goal === 'Practice trading' ? 10
    : goal === 'Improve strategies' || preferences?.experience === 'Experienced' ? 20 : 0;
  for (let i = 0; i < targetDays; i++) {
    const code = prompts[(step + offset + i) % targetDays];
    const puzzle = puzzleByCode(code);
    if (!puzzle) continue;
    // The standalone puzzle player is English-only. The corresponding
    // practice lessons offer the same concepts and feedback in Amharic.
    if (source.am) {
      const number = available(puzzle.lesson) && exercises[lessons[puzzle.lesson - 1].id].kind !== 'reflect'
        ? puzzle.lesson : 1 + step % lessonSeasons[0].lessons.length;
      return { kind: 'review', number };
    } else if (!practice.attempts[code]?.first) return { kind: 'puzzle', code, topic: puzzle.topic };
  }
  return { kind: 'daily' };
}
