import { parseReviewCandles, replayPriceSupported, validTimeZone } from './chartReview';
import { assets, generateCandles, marketTimeframes, timeframeMilliseconds, type Asset, type Candle, type MarketTimeframe } from './market';
import { closedIndicators } from './marketAnalysis';
import { exitBreakdown, pnl, validateOrder, type Direction } from './simulator';

export type ReplayMetadata = { symbol: string; timeframe: MarketTimeframe; timezone: string; source: string };
export type ReplayData = ReplayMetadata & { id: string; simulated: boolean; candles: Candle[] };
export type ReplayAction = 'watch' | 'wait' | 'hold' | 'close' | Direction;
export type ReplayDecision = { action: ReplayAction; reason: string; quantity?: number; stopLoss?: number; takeProfit?: number; automatic?: boolean };
export type ReplayLog = { id: string; decisions: (ReplayDecision & { repeat?: number })[] };
export const watchDecision: ReplayDecision = { action: 'watch', reason: 'Observe the next close without trading.' };

/** Keep sub-cent costs visible so users can reconcile each leg before rounding the net. */
export function replayFee(value: number) {
  if (!Number.isFinite(value) || value < 0) return '—';
  if (value > 0 && value < 1e-8) return '<$0.00000001';
  return '$' + value.toLocaleString('en-US', { minimumFractionDigits: 5, maximumFractionDigits: 8 });
}

const initialBars = 40;
export const newReplayId = (simulated: boolean, now = Date.now()) =>
  (simulated ? 'simulated-v1-' : 'local-') + now + '-' + Math.random().toString(36).slice(2);

export function simulatedReplay(): ReplayData {
  // Omit the final forming bar of the fixed demonstration series.
  return { id: 'simulated-v1', symbol: assets[0].symbol, source: 'PipWise example', timezone: 'UTC',
    timeframe: '1h', simulated: true, candles: generateCandles(assets[0], '1h').slice(0, -1) };
}

function checkMetadata(metadata: ReplayMetadata) {
  if (!assets.some(a => a.symbol === metadata.symbol)) throw new Error('Choose the symbol recorded in the file.');
  if (!marketTimeframes.includes(metadata.timeframe)) throw new Error('Choose the timeframe recorded in the file.');
  if (typeof metadata.timezone !== 'string' || !validTimeZone(metadata.timezone)) throw new Error('Enter UTC or a fixed offset such as +03:00.');
  if (typeof metadata.source !== 'string' || !metadata.source.trim() || metadata.source.length > 64) throw new Error('Describe the source in 1 to 64 characters.');
}

export function importReplay(text: string, metadata: ReplayMetadata, now = Date.now()): ReplayData {
  checkMetadata(metadata);
  const candles = parseReviewCandles(text, now, metadata);
  const id = newReplayId(false, now);
  return checkReplay({ ...metadata, source: metadata.source.trim(), simulated: false, id, candles }, now);
}

/** Validate the normalized local copy once, never on every playback tick. */
export function checkReplay(data: ReplayData, now = Date.now()) {
  checkMetadata(data);
  const interval = timeframeMilliseconds[data.timeframe];
  if (data.simulated !== false || typeof data.id !== 'string' || !/^local-[0-9]+-[0-9a-z]+$/.test(data.id)
    || !Array.isArray(data.candles) || data.candles.length < 60 || data.candles.length > 5000) throw new Error('Invalid local replay data.');
  data.candles.forEach((bar, i) => {
    if (!bar || !Number.isSafeInteger(bar.time) || bar.time <= 0 || bar.time + interval > now
      || (i && bar.time - data.candles[i - 1].time !== interval)
      || ![bar.open, bar.high, bar.low, bar.close].every(replayPriceSupported)
      || bar.high < Math.max(bar.open, bar.close) || bar.low > Math.min(bar.open, bar.close))
      throw new Error(`Unsupported price or time at row ${i + 1}. Use completed bars with prices between 0.0000000001 and 1 trillion.`);
  });
  return data;
}

export function emptyLog(data: ReplayData): ReplayLog { return { id: data.id, decisions: [] }; }

function validateChoice(choice: ReplayDecision, open: boolean, asset: Asset, cash: number) {
  if (!choice || typeof choice.reason !== 'string' || !choice.reason.trim() || choice.reason.length > 96) throw new Error('Record a short reason before revealing a candle.');
  const { action, automatic, quantity, stopLoss, takeProfit } = choice;
  if (open ? action !== 'hold' && action !== 'close' : !['watch', 'wait', 'buy', 'sell'].includes(action)) throw new Error('Choose an action for the current position.');
  if (action === 'buy' || action === 'sell') {
    if (automatic !== undefined && typeof automatic !== 'boolean') throw new Error('Choose an exit mode.');
    if (automatic && (stopLoss === undefined || takeProfit === undefined)) throw new Error('Set both levels for automatic exits.');
    validateOrder({ cash, positions: [], history: [] }, asset, action, quantity!, stopLoss, takeProfit);
  }
}

type ReplayPosition = {
  direction: Direction; quantity: number; entry: number; fee: number; collateral: number; symbol: string;
  automatic: boolean; stopLoss?: number; takeProfit?: number; openedAt: number;
};

function autoExit(position: ReplayPosition, candle: Candle) {
  if (!position.automatic) return;
  const buy = position.direction === 'buy';
  const stop = position.stopLoss!;
  const target = position.takeProfit!;
  if (buy ? candle.open <= stop : candle.open >= stop) return { price: candle.open, reason: 'Stop at open' };
  if (buy ? candle.open >= target : candle.open <= target) return { price: candle.open, reason: 'Target at open' };
  const stopped = buy ? candle.low <= stop : candle.high >= stop;
  const reached = buy ? candle.high >= target : candle.low <= target;
  if (stopped && reached) return 'ambiguous';
  if (stopped) return { price: stop, reason: 'Stop touched' };
  if (reached) return { price: target, reason: 'Target touched' };
}

export type ReplayEvent = { decision: ReplayDecision & { repeat?: number }; decidedAt: number; message: string; entry?: number; exit?: number; entryFee?: number; exitFee?: number; net?: number };

/** Neither indicators, coaching, nor wallet math receive the source's hidden
 * suffix. The decision log and the file are sufficient to restore exact fills. */
function replayVisible(asset: Asset, timeframe: MarketTimeframe, visible: Candle[], log: ReplayLog) {
  let position: ReplayPosition | null = null;
  let balance = 10000;
  let ambiguous = 0;
  let closed = 0;
  let fees = 0;
  const events: ReplayEvent[] = [];
  let cursor = initialBars;
  for (const choice of log.decisions) {
    const previous = visible[cursor - 1];
    validateChoice(choice, !!position, { ...asset, price: previous.close }, balance);
    const bar = visible[cursor];
    const event: ReplayEvent = { decision: choice, decidedAt: previous.time + timeframeMilliseconds[timeframe], message: 'No order placed' };
    cursor += choice.repeat ?? 1;
    if (choice.action === 'hold') event.message = 'Kept position open';
    if (choice.action === 'buy' || choice.action === 'sell') {
      try {
        const { fee, collateral } = validateOrder({ cash: balance, history: [], positions: [] }, { ...asset, price: bar.open }, choice.action, choice.quantity!, choice.stopLoss, choice.takeProfit);
        position = { direction: choice.action, symbol: asset.symbol, quantity: choice.quantity!, entry: bar.open, fee, collateral, automatic: !!choice.automatic,
          stopLoss: choice.stopLoss, takeProfit: choice.takeProfit, openedAt: bar.time };
        event.entry = bar.open;
        event.entryFee = fee;
        event.message = 'Filled at revealed open';
      } catch {
        event.message = 'Skipped at open. The new price invalidated the levels or cash check.';
      }
    }
    if (position) {
      const exit = choice.action === 'close' ? { price: bar.open, reason: 'Manual exit at open' } : autoExit(position, bar);
      if (exit === 'ambiguous') {
        ambiguous++;
        // Neither hypothetical outcome is knowable. Keep the entire order
        // outside the replay balance and fee totals, including the entry fee.
        event.message = 'Ambiguous. Both levels were touched. This order and its fees are excluded.';
        position = null;
      } else if (exit) {
        const { net, exitFee } = exitBreakdown(position, exit.price);
        balance += net;
        fees += position.fee + exitFee;
        closed++;
        Object.assign(event, { message: exit.reason, entry: position.entry, entryFee: position.fee, exit: exit.price, exitFee, net });
        position = null;
      }
    }
    events.push(event);
  }
  const last = visible[visible.length - 1];
  const gain = position ? pnl(position, last.close)! : 0;
  const charged = position?.fee ?? 0;
  // Match the order engine's rounding tolerance only for a validated entry.
  // A genuine negative closed balance must still be visible.
  const cash = position ? Math.max(0, balance - (position.collateral + charged)) : balance;
  const wallet = { position, cash, equity: balance - charged + gain, fees: fees + charged, closed, ambiguous, realized: balance - 10000 };
  const prior = visible.slice(-21, -1);
  const observation = last.close > Math.max(...prior.map(bar => bar.high)) ? 'Closed above the previous 20 highs.'
    : last.close < Math.min(...prior.map(bar => bar.low)) ? 'Closed below the previous 20 lows.' : 'Closed inside the previous 20-bar range.';
  return { asset: { ...asset, price: last.close, change: 0 }, candles: visible, timeframe, wallet, events, observation,
    clock: last.time + timeframeMilliseconds[timeframe], indicators: closedIndicators(visible) };
}

export function replayFrame(data: ReplayData, log: ReplayLog) {
  if (log.id !== data.id || !Array.isArray(log.decisions) || log.decisions.length > 5000) throw new Error('Mismatched replay history.');
  let count = initialBars;
  for (const decision of log.decisions) {
    const repeat = decision.repeat ?? 1;
    if (!Number.isSafeInteger(repeat) || repeat < 1 || (repeat > 1 && decision.action !== 'watch')) throw new Error('Invalid replay sequence.');
    count += repeat;
  }
  if (count > data.candles.length) throw new Error('Replay already finished.');
  const asset = assets.find(item => item.symbol === data.symbol)!;
  return { ...replayVisible(asset, data.timeframe, data.candles.slice(0, count), log), finished: count === data.candles.length };
}

/** Lock the action using only the last visible close. The caller must save this
 * log before deriving the next frame. Continuous observation is run-length encoded. */
export function decideReplay(log: ReplayLog, frame: ReturnType<typeof replayFrame>, choice: ReplayDecision): ReplayLog {
  if (frame.finished) throw new Error('Replay already finished.');
  validateChoice(choice, !!frame.wallet.position, frame.asset, frame.wallet.cash);
  const previous = log.decisions[log.decisions.length - 1];
  const repeat = choice.action === 'watch' && previous?.action === 'watch' && previous.reason === choice.reason;
  const decision = repeat ? { ...previous, repeat: (previous.repeat ?? 1) + 1 } : { ...choice, reason: choice.reason.trim(), repeat: 1 };
  return { ...log, decisions: [...(repeat ? log.decisions.slice(0, -1) : log.decisions), decision] };
}
