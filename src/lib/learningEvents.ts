import { answeredPuzzles, practiceSummary, type PracticeLog } from './practiceLog';
import { learningLabel } from './learningLabels';
import { puzzleByCode } from './puzzles';
import type { Position } from './simulator';

// Existing local records are the event log. Derive events on demand rather than
// duplicating journal data or leaving a second copy behind after deletion.
export function learningEvents(log: PracticeLog, history: Position[]) {
  const events = new Set<string>();
  for (const [id, attempt] of Object.entries(log.attempts)) {
    events.add('challenge_start/' + id);
    if (attempt.first) events.add('first_answer/' + id);
    if (attempt.explained) events.add('explanation/' + id);
    if (attempt.tries > 1) events.add('retry/' + id);
    if (attempt.openedShare) events.add('share_sheet_opened/' + id);
  }
  if (history.length) events.add('first_trade_closed');
  for (const p of history) if (p.journal && p.journal.answer !== 'skip') events.add('reflection/' + p.id);
  return events;
}
export function earnedProgress(log: PracticeLog, history: Position[], courseDays: string[] = []) {
  const reviewed = history.flatMap(p => p.journal?.answer && p.journal.answer !== 'skip' && Number.isFinite(Date.parse(p.journal.reviewedAt))
    ? [new Date(p.journal.reviewedAt).toISOString().slice(0,10)] : []);
  const stats = practiceSummary(log, [...courseDays,...reviewed]);
  const events = learningEvents(log, history);
  const earned: string[] = [];
  if (stats.spottedFees) earned.push('Spotted both fees');
  if (stats.waited) earned.push('Waited for confirmation');
  // Before automatic exits every practice close was manual.
  if (history.some(p => !p.exitReason || p.exitReason === 'manual')) earned.push('First manual close');
  if (history.some(p => events.has('reflection/' + p.id))) earned.push('First review');
  if (history.some(p => p.journal?.answer === 'yes')) earned.push('Kept my plan · self-reported');
  return { ...stats, earned };
}
export function learningReport(log: PracticeLog, am = false) {
  const ordered = answeredPuzzles(log);
  const completed = ordered.length;
  const lastCorrect = [...ordered].reverse().find(a => a.first === puzzleByCode(a.id)?.correct);
  const mastered = lastCorrect && puzzleByCode(lastCorrect.id)?.topic;
  const size = Math.floor(ordered.length / 2);
  const score = (group: typeof ordered) => group.filter(a => a.first === puzzleByCode(a.id)?.correct).length;
  if (!mastered || size === 0) return null;
  // This projection has no access to the wallet, account, import, or journal.
  if (am) return ['PipWise · የትምህርት ሪፖርቴ', completed + ' የልምምድ ጥያቄዎችን አጠናቅቄአለሁ።',
    'በመጀመሪያ ሙከራ ትክክል · በመጀመሪያዎቹ ' + size + ' ጥያቄዎች ' + score(ordered.slice(0,size)) + '/' + size +
    ' · በመጨረሻዎቹ ' + size + ' ጥያቄዎች ' + score(ordered.slice(-size)) + '/' + size,
    'በትክክል የመለስኩት ርዕስ · ' + learningLabel(mastered, true)].join('\n');
  return ['PipWise · My learning report', completed + ' simulated exercises completed',
    'Correct on the first try · first ' + size + ' exercises ' + score(ordered.slice(0,size)) + '/' + size +
    ' · latest ' + size + ' exercises ' + score(ordered.slice(-size)) + '/' + size,
    'Concept I got right · ' + mastered].join('\n');
}
