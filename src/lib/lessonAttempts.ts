import { exercises, type Exercise } from './lessonExercises';
import { lessons } from './lessons';

export type LessonMode = 'course' | 'practice';
export type Attempt = {
  round: number;
  order: string[];
  answers: string[];
  checked: boolean;
  // Saved view of the line/candle comparison or manual close example.
  step: number;
};
export type LessonProgress = {
  version: 1;
  first: Record<string, boolean>;
  days?: string[];
  // Missing on earlier installs. One credit is resumable, two unlock the season.
  seasonRewards?: Partial<Record<number, 1 | 2>>;
  course: Record<string, Attempt>;
  practice: Record<string, Attempt>;
};
export const initialProgress: LessonProgress = { version: 1, first: {}, course: {}, practice: {} };

export function numericAnswer(input: string): number | null {
  const text = input.trim().replace(/^−/, '-').replace(',', '.');
  if (text.length > 32 || !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function matchesField(input: string, { expected, decimals }: Exercise['fields'][number]) {
  const value = numericAnswer(input);
  if (value === null) return false;
  // Compare rounded values, not a tolerance around the unrounded solution.
  // For example 103.33333 rounds to 103.33, never 103.34.
  return decimals === undefined ? value === expected : expected.toFixed(decimals) === value.toFixed(decimals);
}

function validAnswers(id: string, attempt: Attempt, complete: boolean) {
  const { kind, fields } = exercises[id];
  const { order, answers, step } = attempt;
  if (kind === 'number') return answers.length === fields.length
    && answers.every(x => x.length <= 32 && (!complete || numericAnswer(x) !== null))
    && (!complete || id !== 'manual-targets' || step === 2);
  if (kind === 'reflect') return answers.length === 1 && answers[0].length <= 600 && (!complete || !!answers[0].trim());
  if (complete && id === 'chart-types' && step !== 1) return false;
  const limit = kind === 'order' ? order.length : 1;
  return (complete ? answers.length === limit : answers.length <= limit)
    && new Set(answers).size === answers.length && answers.every(x => order.includes(x));
}

export function canSubmit(id: string, attempt: Attempt) {
  return !attempt.checked && validAnswers(id, attempt, true);
}

export function result(id: string, attempt: Attempt) {
  const { kind, fields, choices } = exercises[id];
  if (!attempt.checked || kind === 'reflect') return null;
  if (kind === 'number') return fields.every((field, i) => matchesField(attempt.answers[i], field));
  if (kind === 'order') return choices.every((choice, i) => choice.id === attempt.answers[i]);
  return attempt.answers[0] === 'match';
}

export function canFinish(id: string, attempt?: Attempt) {
  return !!attempt?.checked && result(id, attempt) !== false;
}

function validAttempt(id: string, attempt: Attempt) {
  if (!Object.hasOwn(exercises, id) || !attempt || !Number.isSafeInteger(attempt.round) || attempt.round < 1) return false;
  const { order, answers, checked, step } = attempt;
  const { choices } = exercises[id];
  const maxStep = id === 'manual-targets' ? 2 : id === 'chart-types' ? 1 : 0;
  return typeof checked === 'boolean' && Number.isInteger(step) && step >= 0 && step <= maxStep
    && Array.isArray(order) && order.length === choices.length && choices.every(x => order.includes(x.id))
    && Array.isArray(answers) && answers.every(x => typeof x === 'string') && validAnswers(id, attempt, checked);
}
const record = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x);
function validDays(days?: string[]) {
  return days === undefined || (Array.isArray(days) && days.length === new Set(days).size && days.every(day =>
    typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day));
}

const seasonSize = 10;
const seasonCount = Math.ceil(lessons.length / seasonSize);
/** Use one set of boundaries for the roadmap and unlock checks. Content
 * chapters remain available as a separate way to browse the same lessons.
 */
export const lessonSeasons = Array.from({ length: seasonCount }, (_, index) => {
  const start = index * seasonSize;
  const last = Math.min(start + seasonSize, lessons.length);
  return { season: index + 1, first: start + 1, last, lessons: lessons.slice(start, last) };
});

function rewardedSeason(season: number) {
  return Number.isInteger(season) && season >= 2 && season <= seasonCount;
}

function validSeasonRewards(rewards: LessonProgress['seasonRewards']) {
  return rewards === undefined || (record(rewards) && Object.entries(rewards).every(([key, earned]) =>
    String(Number(key)) === key && rewardedSeason(Number(key)) && (earned === 1 || earned === 2)));
}

export function validProgress(value: LessonProgress) {
  return !!value && value.version === 1 && validDays(value.days) && record(value.first) && record(value.course) && record(value.practice)
    && validSeasonRewards(value.seasonRewards)
    && Object.entries(value.first).every(([id, score]) => typeof score === 'boolean' && Object.hasOwn(exercises, id) && exercises[id].kind !== 'reflect')
    && Object.entries(value.course).every(([id, attempt]) => validAttempt(id, attempt))
    && Object.entries(value.practice).every(([id, attempt]) => validAttempt(id, attempt));
}

function freshAttempt(id: string, round: number, random: () => number): Attempt {
  const { choices, fields, kind } = exercises[id];
  const order = choices.map(x => x.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { round, order, answers: kind === 'reflect' ? [''] : fields.map(() => ''), checked: false, step: 0 };
}

export function openAttempt(progress: LessonProgress, mode: LessonMode, id: string, random = Math.random): LessonProgress {
  if (progress[mode][id] || !Object.hasOwn(exercises, id)) return progress;
  return { ...progress, [mode]: { ...progress[mode], [id]: freshAttempt(id, 1, random) } };
}

export type AttemptAction =
  | { type: 'select'; choice: string }
  | { type: 'input'; field: number; text: string }
  | { type: 'step'; next: number }
  | { type: 'undo' }
  | { type: 'check'; review: boolean }
  | { type: 'retry' };

export function act(progress: LessonProgress, mode: LessonMode, id: string, round: number, action: AttemptAction, random = Math.random, now?: Date): LessonProgress {
  const current = progress[mode][id];
  if (!current || current.round !== round || current.checked !== (action.type === 'retry')) return progress;
  const { kind } = exercises[id];
  const next = { ...current };
  let { first, days } = progress;
  switch (action.type) {
    case 'select':
      if (!current.order.includes(action.choice) || current.answers.includes(action.choice)) return progress;
      next.answers = kind === 'order' ? [...current.answers, action.choice] : [action.choice];
      break;
    case 'input':
      if (kind !== 'number' && kind !== 'reflect') return progress;
      next.answers = current.answers.map((answer, i) => i === action.field ? action.text : answer);
      break;
    case 'step':
      if (id === 'manual-targets' && action.next !== current.step + 1) return progress;
      next.step = action.next;
      break;
    case 'undo':
      if (kind !== 'order') return progress;
      next.answers = current.answers.slice(0, -1);
      break;
    case 'check': {
      if (!canSubmit(id, current)) return progress;
      next.checked = true;
      const day = (now ?? new Date()).toISOString().slice(0, 10);
      if (!days?.includes(day)) days = [...(days ?? []), day];
      const score = result(id, next);
      // A migrated completion is a review. Do not reconstruct historical scores.
      if (mode === 'course' && !action.review && score !== null && !Object.hasOwn(first, id))
        first = { ...first, [id]: score };
      break;
    }
    case 'retry':
      return { ...progress, [mode]: { ...progress[mode], [id]: freshAttempt(id, round + 1, random) } };
  }
  if (!validAttempt(id, next)) return progress;
  return { ...progress, first, days, [mode]: { ...progress[mode], [id]: next } };
}

/** The original workspace list remains authoritative. Never replace, count or
 * award a score to an unknown legacy ID. Out-of-order completions stay open.
 */
export function coursePath(completed: string[]) {
  const saved = new Set(completed);
  const next = lessons.find(x => !saved.has(x.id));
  return {
    next, count: lessons.filter(x => saved.has(x.id)).length,
    unlocked: (id: string) => saved.has(id) || id === next?.id,
  };
}

export function completeLesson(progress: LessonProgress, completed: string[], id: string) {
  return coursePath(completed).next?.id === id && canFinish(id, progress.course[id])
    ? [...completed, id] : completed;
}

export type SeasonGate = {
  season: number;
  first: number;
  last: number;
  earned: 0 | 1;
  eligible: boolean;
};

/** Season numbers follow the course order. Chapters have different lengths.
 * A previous release may have saved a course attempt or just a completion.
 * Keep that season available, but don't count uncredited practice as access.
 */
export function getSeasonGate(progress: LessonProgress, lessonNumber: number, completed: readonly string[]): SeasonGate | null {
  if (!Number.isInteger(lessonNumber) || lessonNumber <= seasonSize || lessonNumber > lessons.length) return null;
  const { season, first, last, lessons: entries } = lessonSeasons[Math.floor((lessonNumber - 1) / seasonSize)];
  const earned = progress.seasonRewards?.[season] ?? 0;
  if (earned === 2) return null;
  const saved = new Set(completed);
  if (entries.some(({ id }) => progress.course[id] || saved.has(id))) return null;
  const eligible = lessons.slice(0, first - 1).every(({ id }) => saved.has(id));
  return { season, first, last, earned, eligible };
}

/** Apply a reward to the specific offer the learner accepted. Run inside
 * store.update so duplicate callbacks always see the most recent credit.
 */
export function grantSeasonReward(progress: LessonProgress, season: number, expectedEarned: number, completed: readonly string[]): LessonProgress {
  if (!rewardedSeason(season)) return progress;
  const gate = getSeasonGate(progress, (season - 1) * seasonSize + 1, completed);
  if (!gate?.eligible || gate.earned !== expectedEarned) return progress;
  return { ...progress, seasonRewards: { ...progress.seasonRewards, [season]: gate.earned === 0 ? 1 : 2 } };
}

export function suggestedReview(progress: LessonProgress) {
  return lessons.find(({ id }) => progress.first[id] === false && canFinish(id, progress.course[id])
    && !canFinish(id, progress.practice[id]));
}
