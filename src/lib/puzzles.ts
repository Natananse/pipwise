import { dailyBank } from './dailyPuzzles';
import { assets } from './market';
import { closePosition, exitBreakdown, feeRate, initialWallet, openOrder } from './simulator';

export type Choice = { id: string; label: string; feedback: string };
export type Plot = {
  range?: boolean; hypotheticalAfter?: number; values: number[]; start: string; end: string;
  /** Only a complete simulated tick sequence can supply the high and low within each interval. */
  movesPerCandle?: number;
};

export function puzzleCandles({ values, movesPerCandle: moves, range, hypotheticalAfter }: Plot) {
  if (!moves || !Number.isInteger(moves) || moves < 1 || range || hypotheticalAfter !== undefined || (values.length - 1) % moves !== 0) return [];
  // The close of an interval is also the next one's opening tick.
  const bars = [];
  for (let i = 0; i + moves < values.length; i += moves) {
    const ticks = values.slice(i, i + moves + 1);
    bars.push({ open: ticks[0], high: Math.max(...ticks), low: Math.min(...ticks), close: ticks[moves] });
  }
  return bars;
}
export type Puzzle = {
  id: string; version: 1; topic: string; lesson: number; question: string;
  facts: string; source: 'Simulated exercise'; chart: Plot;
  choices: Choice[]; correct: string; explanation: string;
  calculation?: { gross: number; opening: number; closing: number; total: number; net: number };
};

const euros = assets.find(asset => asset.symbol === 'EUR/USD')!;
export const signedUSD = (value: number, digits = 2) =>
  (value < 0 ? '−' : value > 0 ? '+' : '') + '$' + Math.abs(value).toFixed(digits);
export const feeCode = 'PW21';
export const followUp = 'PW51';

function feePuzzle(exit: number, second: boolean): Puzzle {
  const entry = 1.085, size = 1000;
  // This disposable wallet is never passed to Workspace. Use real execution and conversion rules.
  const trial = openOrder(initialWallet, { ...euros, price: entry }, 'buy', size, undefined, undefined, { pricingSource: 'moving-demo-v1' });
  const order = trial.positions[0];
  const trade = closePosition(trial, order.id, exit).history[0];
  const { gross } = exitBreakdown(order, exit);
  const opening = trade.fee, closing = trade.exitFee!, total = opening + closing, net = trade.pnl!;
  const perSide = (feeRate * 100).toFixed(2) + '%';
  const grossChoice = { id: 'gross', label: signedUSD(gross), feedback: 'That is the price move alone. Both the opening fee and the closing fee still come out.' };
  const netChoice = { id: 'net', label: signedUSD(net), feedback: 'You included both fees. Subtract them from the price move before rounding.' };
  const choices = second ? [grossChoice, netChoice,
    { id: 'over', label: '−$0.03', feedback: 'A loss of 3¢ would require 53¢ in costs. Calculate each fee on its own trade value.' },
  ] : [grossChoice,
    { id: 'one', label: signedUSD(gross - opening), feedback: 'That covers just the opening fee. Closing the position costs another fee on the exit value.' },
    netChoice];
  return {
    id: second ? followUp : feeCode, version: 1, topic: 'Fees', lesson: 67,
    question: second ? 'Five pips up. What did I earn after fees?' : 'Price went up. Did I profit?',
    source: 'Simulated exercise',
    facts: `EUR/USD · Buy ${size.toLocaleString('en-US')} units\n${perSide} to open + ${perSide} to close`,
    chart: { start: 'Entry ' + entry.toFixed(5), end: 'Exit ' + exit.toFixed(5), movesPerCandle: 2,
      values: [0, .25, .15, .4, .35, .7, .6, .85, 1].map(t => Number((entry + (exit - entry) * t).toFixed(5))) },
    choices, correct: netChoice.id, calculation: { gross, opening, closing, total, net },
    explanation: second
      ? 'The move now earned 50¢. Both fees still cost about 43¢, so the extra three pips covered the costs.'
      : 'The move earned 20¢. Opening and closing cost about 43¢.',
  };
}

export const puzzles: Puzzle[] = [feePuzzle(1.08520, false), feePuzzle(1.08550, true), ...dailyBank];
export function puzzleByCode(code: string) {
  return puzzles.find(p => p.id === code.trim().toUpperCase());
}
export function optionsInOrder(p: Puzzle, order: string[]) {
  return order.map(id => p.choices.find(choice => choice.id === id)!);
}
export function publicPuzzle(code: string) {
  const puzzle = puzzleByCode(code);
  if (!puzzle) throw new Error('Unknown exercise code.');
  const { id, question, facts, source, chart, choices } = puzzle;
  return { id, question, facts, source, chart, options: choices.map(c => c.label) };
}
export type PublicPuzzle = ReturnType<typeof publicPuzzle>;
export function shortCaption(code: string) {
  const p = publicPuzzle(code);
  return `PipWise · ${p.question} Open ${p.id} in Analyse. Simulated exercise.`;
}
export function puzzleCaption(code: string) {
  const p = publicPuzzle(code);
  return ['PipWise · ' + p.source, p.facts, p.chart.start + (p.chart.range ? ' · ' : ' → ') + p.chart.end, p.question,
    ...p.options.map((item, i) => String.fromCharCode(65 + i) + ' · ' + item),
    'Enter ' + p.id + ' in Analyse · pipwise://puzzle?code=' + p.id].join('\n');
}
