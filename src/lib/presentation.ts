import { feeCode, followUp, optionsInOrder, puzzleByCode } from './puzzles';
import type { PracticeLog } from './practiceLog';

export function presentationFrame(code: string, elapsed: number, log: PracticeLog) {
  const initial = puzzleByCode(code) ?? puzzleByCode(feeCode)!;
  const second = initial.id === feeCode && elapsed >= 14000;
  const puzzle = second ? puzzleByCode(followUp)! : initial;
  const reveal = elapsed >= 8000 && !second;
  const active = log.attempts[log.active];
  const attempt = active?.id === puzzle.id ? active : log.attempts[puzzle.id];
  const options = optionsInOrder(puzzle, attempt?.order ?? puzzle.choices.map(c => c.id)).map((c,i) =>
    ({ ...c, letter: String.fromCharCode(65 + i) }));
  const end = initial.id === feeCode ? 20000 : 14000;
  return {
    puzzle, options, reveal, second, end, finished: elapsed >= end,
    answer: reveal ? options.find(c => c.id === puzzle.correct)! : undefined,
    selected: reveal ? attempt?.choice : undefined,
    question: 'What’s your answer — ' + options.slice(0,-1).map(c => c.letter).join(', ') + ' or ' + options.at(-1)!.letter + '?',
  };
}
