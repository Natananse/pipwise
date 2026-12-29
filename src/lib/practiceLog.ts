import { feeCode, followUp, puzzleByCode, puzzles, type Puzzle } from './puzzles';

export type Attempt = {
  id: string; version: 1; order: string[]; step: 'question' | 'explanation';
  first?: string; choice?: string; math: boolean; tries: number;
  started: string; answered?: string; explained?: boolean; openedShare?: boolean;
  day?: string;
};
export type PracticeLog = { version: 1; active: string; attempts: Record<string, Attempt> };
export const emptyPractice: PracticeLog = { version: 1, active: feeCode, attempts: {} };
const dayMs = 86400000;
export const dayOf = (date: Date) => date.toISOString().slice(0, 10);
export const nextDay = (date: Date) => new Date((Math.floor(date.getTime() / dayMs) + 1) * dayMs);
const dayKey = (day: string) => 'daily-' + day;
export function dailyPuzzle(date: Date) {
  // v1 rotates this frozen list once per UTC day. New banks need a new schedule.
  const index = Math.floor(date.getTime() / dayMs);
  return puzzles[((index % puzzles.length) + puzzles.length) % puzzles.length];
}
export function validPractice(log: PracticeLog) {
  if (log?.version !== 1 || !log.attempts || typeof log.attempts !== 'object' || Array.isArray(log.attempts) ||
    !(log.active === feeCode || Object.hasOwn(log.attempts, log.active))) return false;
  return Object.entries(log.attempts).every(([key,a]) => {
    if (typeof a?.id !== 'string') return false;
    const p = puzzleByCode(a.id);
    return p && p.id === a.id && p.version === a.version && Number.isSafeInteger(a.tries) && a.tries >= 1 &&
      (a.day === undefined ? key === a.id : key === dayKey(a.day) && /^\d{4}-\d\d-\d\d$/.test(a.day) && Number.isFinite(Date.parse(a.day))) &&
      Array.isArray(a.order) && a.order.length === p.choices.length && p.choices.every(c => a.order.includes(c.id)) &&
      typeof a.math === 'boolean' && Number.isFinite(Date.parse(a.started)) &&
      (a.first === undefined || (a.order.includes(a.first) && !!a.answered && Number.isFinite(Date.parse(a.answered)))) &&
      ((a.step === 'question' && !a.choice) || (a.step === 'explanation' && !!a.first && !!a.choice && a.order.includes(a.choice)));
  });
}
export function startPuzzle(log: PracticeLog, p: Puzzle, now = new Date(), day?: string): PracticeLog {
  const key = day ? dayKey(day) : p.id;
  if (log.attempts[key]) return log.active === key ? log : { ...log, active: key };
  const attempt: Attempt = {
    id: p.id, version: p.version, order: p.choices.map(c => c.id), day,
    started: now.toISOString(), tries: 1, step: 'question', math: false,
  };
  return { ...log, active: key, attempts: { ...log.attempts, [key]: attempt } };
}
export function dailyStatus(log: PracticeLog, now: Date) {
  const day = dayOf(now);
  const unfinished = Object.values(log.attempts).find(a => a.day && !a.first);
  return { day, unfinished, today: log.attempts[dayKey(day)] };
}
export function beginDaily(log: PracticeLog, now: Date) {
  const { unfinished, day } = dailyStatus(log, now);
  if (unfinished?.day) return startPuzzle(log, puzzleByCode(unfinished.id)!, now, unfinished.day);
  return startPuzzle(log, dailyPuzzle(now), now, day);
}
export type PuzzleAction = 'answer' | 'math' | 'retry' | 'another' | 'shared' | 'explain';
export function advance(log: PracticeLog, code: string, action: PuzzleAction, id?: string, now = new Date()): PracticeLog {
  const a = log.attempts[code];
  if (!a || log.active !== code) return log;
  let next: Attempt;
  if (action === 'answer') {
    if (a.step !== 'question' || !id || !a.order.includes(id)) return log;
    next = { ...a, choice: id, first: a.first ?? id, answered: a.answered ?? now.toISOString(), step: 'explanation' };
  } else if (action === 'shared') {
    if (a.openedShare) return log;
    next = { ...a, openedShare: true };
  } else {
    if (a.step !== 'explanation') return log;
    if (action === 'another') return startPuzzle(log, puzzleByCode(a.id === feeCode ? followUp : feeCode)!, now);
    if (action === 'retry') next = { ...a, tries: a.tries + 1, step: 'question', choice: undefined, math: false };
    else if (action === 'math') next = { ...a, math: !a.math };
    else if (action === 'explain' && !a.explained) next = { ...a, explained: true };
    else return log;
  }
  return { ...log, attempts: { ...log.attempts, [code]: next } };
}

/** Input is a sorted list of distinct UTC dates. */
export function bestLearningStreak(days: readonly string[]) {
  let best = 0, run = 0;
  days.forEach((day, index) => {
    run = index && Date.parse(day) - Date.parse(days[index-1]) === dayMs ? run + 1 : 1;
    best = Math.max(run,best);
  });
  return best;
}

export function answeredPuzzles(log: PracticeLog) {
  return Object.values(log.attempts).filter(a => a.first && a.answered)
    .sort((a,b) => Date.parse(a.answered!) - Date.parse(b.answered!));
}

export function practiceSummary(log: PracticeLog, otherDays: string[] = []) {
  const done = answeredPuzzles(log);
  const right = done.filter(a => a.first === puzzleByCode(a.id)?.correct);
  const days = [...new Set([...otherDays, ...done.map(a => dayOf(new Date(a.answered!)))])].sort();
  const best = bestLearningStreak(days);
  const latestMiss = [...done].reverse().find(a => a.choice !== puzzleByCode(a.id)?.correct && a.step === 'explanation');
  const topics = [...new Set(done.map(a => puzzleByCode(a.id)!.topic))];
  return {
    completed: done.length, correct: right.length, best, days, topics,
    daily: done.filter(a => a.day).length, spottedFees: right.some(a => a.id === feeCode || a.id === followUp),
    waited: right.some(a => a.id === 'WT11' || a.id === 'FD11'),
    suggestion: latestMiss && puzzleByCode(latestMiss.id),
    suggestionKey: latestMiss?.day ? dayKey(latestMiss.day) : latestMiss?.id,
    mastered: right.length ? puzzleByCode(right[right.length-1].id)!.topic : undefined,
  };
}
