/** The only trade facts accepted by the remote coach. Neither prices nor
 * identifiers, dates, instrument names or journal content are needed. */
const summaries = {
  'fees-reversed-gain': ['The move was favorable, but fees erased the gain.', 'Costs outweighed a positive move and left a net loss.'],
  'gain-after-fees': ['The move covered both fees and left a gain.', 'The result stayed positive after costs.'],
  'loss-before-fees': ['Costs added to a loss on the price move.', 'The price move was negative before costs were applied.'],
  'fees-only': ['The price stayed unchanged, so fees explain the loss.', 'With no price movement, the costs created a loss.'],
  'break-even': ['The result was flat after costs.', 'The trade broke even after fees.'],
} as const;
export type TradeFacts = { result: keyof typeof summaries; side: 'buy' | 'sell' };
export type TradeCopy = { summary: string; question: string };
const only = (value: unknown, keys: string[]): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));

export function validTradeFacts(input: unknown): input is TradeFacts {
  return only(input, ['result', 'side']) && typeof input.result === 'string'
    && Object.prototype.hasOwnProperty.call(summaries, input.result)
    && (input.side === 'buy' || input.side === 'sell');
}

export function tradeCopyOptions(input: TradeFacts) {
  return {
    summaries: summaries[input.result] as readonly string[],
    questions: [
      input.side === 'buy' ? 'How does subtracting entry from exit explain this buy?' : 'How does subtracting exit from entry explain this sell?',
      'How does the result change when you include both fees?',
      'What would the result have been with no price movement?',
    ],
  };
}

/** Constrained language on both sides of the network. Never render arbitrary
 * model prose, even if a response is otherwise well formed. */
export function parseTradeCopy(input: TradeFacts, text: string): TradeCopy | null {
  if (!validTradeFacts(input) || typeof text !== 'string' || text.length > 512) return null;
  try {
    const output: unknown = JSON.parse(text);
    const options = tradeCopyOptions(input);
    if (only(output, ['summary', 'question']) && typeof output.summary === 'string' && typeof output.question === 'string'
      && options.summaries.includes(output.summary) && options.questions.includes(output.question))
      return { summary: output.summary, question: output.question };
  } catch { /* Fall back to the local explanation. */ }
  return null;
}
