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
const summariesAm: Record<TradeFacts['result'], string> = {
  'fees-reversed-gain': 'የዋጋው ለውጥ ትርፍ ቢያስገኝም ክፍያዎቹ ከትርፉ ስለበለጡ ውጤቱ ኪሳራ ሆነ።',
  'gain-after-fees': 'ሁለቱንም ክፍያዎች ከቀነሱ በኋላ ትርፍ ቀርቷል።',
  'loss-before-fees': 'የዋጋው ለውጥ ኪሳራ አስከትሏል። ክፍያዎቹም ኪሳራውን ጨምረዋል።',
  'fees-only': 'ዋጋው አልተለወጠም። ኪሳራው ከክፍያዎቹ ብቻ የመጣ ነው።',
  'break-even': 'ከክፍያዎቹ በኋላ ትርፍም ኪሳራም የለም።',
};

export function studyQuestions(side: TradeFacts['side'], am = false) {
  return {
    direction: am ? (side === 'buy' ? 'ለግዢ የመክፈቻውን ዋጋ ከመዝጊያው ዋጋ ሲቀንሱ ምን ያሳያል?' : 'ለሽያጭ የመዝጊያውን ዋጋ ከመክፈቻው ዋጋ ሲቀንሱ ምን ያሳያል?')
      : side === 'buy' ? 'How does subtracting entry from exit explain this buy?' : 'How does subtracting exit from entry explain this sell?',
    fees: am ? 'ሁለቱንም ክፍያዎች ሲያካትቱ ውጤቱ እንዴት ይለወጣል?' : 'How does the result change when you include both fees?',
    flat: am ? 'ዋጋው ባይለወጥ ውጤቱ ምን ይሆን ነበር?' : 'What would the result have been with no price movement?',
    size: am ? 'ዋጋዎቹ ሳይቀየሩ መጠኑ ግማሽ ቢሆን ውጤቱ እንዴት ይለወጣል?' : 'What would half the quantity change at the same prices?',
  };
}
export type StudyTopic = keyof ReturnType<typeof studyQuestions>;
export function studyPrompt(input: TradeFacts, copy: TradeCopy, am: boolean) {
  const options = studyQuestions(input.side);
  const topic = (Object.keys(options) as StudyTopic[]).find(key => options[key] === copy.question);
  if (!topic || !tradeCopyOptions(input).summaries.includes(copy.summary)) return null;
  return { topic, question: studyQuestions(input.side, am)[topic], summary: am ? summariesAm[input.result] : copy.summary };
}
const only = (value: unknown, keys: string[]): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));

export function validTradeFacts(input: unknown): input is TradeFacts {
  return only(input, ['result', 'side']) && typeof input.result === 'string'
    && Object.prototype.hasOwnProperty.call(summaries, input.result)
    && (input.side === 'buy' || input.side === 'sell');
}

export function tradeCopyOptions(input: TradeFacts) {
  // Installed clients allow only these three response strings. Extra
  // exercises like changing quantity are available locally on newer builds.
  const { direction, fees, flat } = studyQuestions(input.side);
  return {
    summaries: summaries[input.result] as readonly string[],
    questions: [direction, fees, flat],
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
