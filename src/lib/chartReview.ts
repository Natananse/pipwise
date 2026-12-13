import type { Candle } from './market';
import { marketTimeframes, timeframeMilliseconds, type MarketTimeframe } from './marketTypes';

export const reviewStrategies = ['ICT', 'SMC', 'MSNR'] as const;
export type ReviewStrategy = typeof reviewStrategies[number];
export type ReviewInput = { symbol: string; timeframe: MarketTimeframe; strategy: ReviewStrategy; context: string };
export type ReviewLevel = { label: string; price: number };
export type FileReview = {
  title: string; source: string; lastClosedAt: number; candlesUsed: number;
  observations: string[]; levels: ReviewLevel[]; scenarios: string[]; limitations: string[];
};
export const maxReviewTextBytes = 1024 * 1024;
export const replayPriceSupported = (price: number) => Number.isFinite(price) && price >= 1e-10 && price <= 1e12;

function timestamp(value: unknown, replay: boolean): number {
  if (typeof value === 'number' || typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value)) {
    const number = Number(value);
    // Historical replay files can have 11–12 digit Unix milliseconds before
    // September 2001. Unix seconds have at most 10 digits through 2286.
    return number < (replay ? 1e10 : 1e12) ? number * 1000 : number;
  }
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/i.test(value)) return NaN;
  const date = value.slice(0, 10);
  const [year, month, day] = date.split('-').map(Number);
  if (new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) !== date) return NaN;
  return Date.parse(value);
}

/** The existing file study can sort rows. Replay must preserve the sequence
 * in the original file and must never silently fill a missing period. */
export function parseReviewCandles(text: string, now = Date.now(), replay?: { timezone: string; timeframe: MarketTimeframe }): Candle[] {
  if (!text.trim() || text.length > maxReviewTextBytes || new TextEncoder().encode(text).length > maxReviewTextBytes) throw new Error('Choose an OHLC CSV or JSON file under 1 MB.');
  if (replay && (!marketTimeframes.includes(replay.timeframe) || !validTimeZone(replay.timezone))) throw new Error('Declare a timeframe and UTC or a fixed offset such as +03:00.');
  let rows: unknown[];
  let csvRow: ((line: string, row: number) => unknown) | undefined;
  if (/^[\s\uFEFF]*[\[{]/.test(text)) {
    let value: unknown;
    try { value = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('The JSON file is not valid.'); }
    rows = Array.isArray(value) ? value : value && typeof value === 'object' && 'candles' in value && Array.isArray(value.candles) ? value.candles : [];
  } else {
    const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    const header = lines.shift()!.split(',').map(value => value.trim().toLowerCase());
    const timeKey = ['time', 'timestamp', 'datetime', 'date'].find(key => header.includes(key));
    if (!timeKey || !['open', 'high', 'low', 'close'].every(key => header.includes(key)) || new Set(header).size !== header.length)
      throw new Error('CSV needs time,open,high,low,close columns. Use UTC ISO timestamps or Unix seconds.');
    rows = lines.filter(line => line.trim());
    csvRow = (line, index) => {
      const values = line.split(',').map(value => {
        const cell = value.trim();
        if (replay && cell.includes('"') && !/^"[^"]*"$/.test(cell)) throw new Error(`Invalid CSV quoting at row ${index}.`);
        return cell.replace(/^"|"$/g, '');
      });
      if (values.length !== header.length) throw new Error(`CSV row ${index} has a different number of columns.`);
      const row = Object.fromEntries(header.map((key, i) => [key, values[i]]));
      return { ...row, time: row[timeKey] };
    };
  }
  if (rows.length > 5000) throw new Error('Import at most 5,000 candles.');
  let previous = 0;
  const candles = rows.map((item, index) => {
    const value = csvRow ? csvRow(item as string, index + 1) : item;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid candle at row ${index + 1}.`);
    const row = value as Record<string, unknown>;
    const numeric = (value: unknown) => typeof value === 'number' ? value : typeof value === 'string' && value.trim() && (!replay || /^(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(value.trim())) ? Number(value) : NaN;
    const rawTime = row.time ?? row.timestamp ?? row.datetime ?? row.date;
    const candle = { time: timestamp(rawTime, !!replay), open: numeric(row.open), high: numeric(row.high), low: numeric(row.low), close: numeric(row.close) };
    if (!Number.isSafeInteger(candle.time) || candle.time <= 0 || candle.time > now || ![candle.open, candle.high, candle.low, candle.close].every(n => Number.isFinite(n) && n > 0)
      || candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close)) throw new Error(`Invalid OHLC or timestamp at row ${index + 1}.`);
    if (replay) {
      // Check the execution range here so a later malformed row cannot mask
      // the first unsupported price. General file study keeps its wider range.
      if (![candle.open, candle.high, candle.low, candle.close].every(replayPriceSupported))
        throw new Error(`Unsupported price at row ${index + 1}. Use prices between 0.0000000001 and 1 trillion.`);
      const zone = typeof rawTime === 'string' && /T/i.test(rawTime)
        ? /T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/i.exec(rawTime)?.[1].toUpperCase() : 'Z';
      if ((zone === 'Z' || zone === '+00:00' ? 'UTC' : zone) !== replay.timezone) throw new Error(`Timestamp must match ${replay.timezone} at row ${index + 1}.`);
      const interval = timeframeMilliseconds[replay.timeframe];
      const delta = candle.time - previous;
      if (index && delta !== interval) {
        const reason = delta === 0 ? 'Duplicate timestamp' : delta < 0 ? 'Out-of-order timestamp' : delta > interval ? 'Time gap' : 'Overlapping candles';
        throw new Error(`${reason} at row ${index + 1}. Expected one ${replay.timeframe} interval.`);
      }
      if (candle.time + interval > now) throw new Error(`Incomplete candle at row ${index + 1}.`);
      previous = candle.time;
    }
    return candle;
  });
  if (rows.length < 60) throw new Error('Import between 60 and 5,000 candles.');
  if (replay) return candles;
  candles.sort((a, b) => a.time - b.time);
  if (candles.some((candle, i) => i > 0 && candle.time === candles[i - 1].time)) throw new Error('Duplicate candle timestamps were found.');
  return candles;
}

export function validTimeZone(value: string) {
  return value === 'UTC' || (/^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(value) && value.slice(1) !== '00:00');
}

export function validateReviewInput(value: unknown): ReviewInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Choose the market, timeframe and method.');
  const input = value as Record<string, unknown>;
  if (typeof input.symbol !== 'string' || !/^[A-Z0-9][A-Z0-9/_.^:-]{0,31}$/.test(input.symbol)
    || !marketTimeframes.includes(input.timeframe as MarketTimeframe) || !reviewStrategies.includes(input.strategy as ReviewStrategy)
    || typeof input.context !== 'string' || input.context.length > 2000) throw new Error('Check the market, timeframe, method and notes (maximum 2,000 characters).');
  return { symbol: input.symbol, timeframe: input.timeframe as MarketTimeframe, strategy: input.strategy as ReviewStrategy, context: input.context.trim() };
}

/** Match the final bar boundary and window used by the on-device study. */
export function studyCandles(candles: Candle[], timeframe: MarketTimeframe, report: FileReview) {
  const span = timeframeMilliseconds[timeframe];
  return candles.filter(bar => bar.time + span <= report.lastClosedAt).slice(-report.candlesUsed);
}

/** Explicit educational rules inspired by these concepts; no trained forecast. */
export function reviewCandles(candles: Candle[], input: ReviewInput, source: string, now = Date.now()): FileReview {
  const duration = timeframeMilliseconds[input.timeframe];
  const closed = candles.filter(candle => candle.time + duration <= now);
  if (closed.length < 60) throw new Error('At least 60 completed candles are needed at the selected timeframe.');
  const bars = closed.slice(-1000);
  const last = bars[bars.length - 1];
  const lookback = bars.slice(-21, -1);
  const high = Math.max(...lookback.map(bar => bar.high));
  const low = Math.min(...lookback.map(bar => bar.low));
  const middle = (high + low) / 2;
  const number = (value: number) => value.toLocaleString('en-US', { maximumSignificantDigits: 8 });
  const observations = [`Last completed close: ${number(last.close)}. The previous 20-bar range is ${number(low)}–${number(high)}.`,
    last.close > high ? 'The close broke above the previous range high.' : last.close < low ? 'The close broke below the previous range low.' : 'The close remains inside the previous range.'];
  const levels: ReviewLevel[] = [{ label: 'Prior 20-bar high', price: high }, { label: 'Range midpoint', price: middle }, { label: 'Prior 20-bar low', price: low }];
  if (input.strategy === 'MSNR') {
    const pivots = bars.slice(2, -2).flatMap((bar, j) => {
      const i = j + 2;
      const neighbors = [bars[i - 2], bars[i - 1], bars[i + 1], bars[i + 2]];
      return neighbors.every(other => bar.high > other.high) ? [{ label: 'Confirmed swing resistance', price: bar.high }]
        : neighbors.every(other => bar.low < other.low) ? [{ label: 'Confirmed swing support', price: bar.low }] : [];
    });
    levels.push(...pivots.slice(-4));
    observations.push('Support and resistance use confirmed five-bar swing points. A level is a reference for a reaction, not a promise of a reversal.');
  } else {
    const sweepHigh = last.high > high && last.close < high;
    const sweepLow = last.low < low && last.close > low;
    observations.push(sweepHigh ? 'The latest candle wicked above the range high and closed back below it: an upper liquidity-sweep pattern.'
      : sweepLow ? 'The latest candle wicked below the range low and closed back above it: a lower liquidity-sweep pattern.' : 'No range liquidity-sweep pattern is confirmed on the latest completed bar.');
    const gaps: ReviewLevel[] = [];
    for (let i = Math.max(2, bars.length - 50); i < bars.length; i++) {
      const prior = bars[i - 2]; const current = bars[i];
      if (current.low > prior.high && !bars.slice(i + 1).some(bar => bar.low <= prior.high)) gaps.push({ label: 'Bullish three-bar gap midpoint', price: (current.low + prior.high) / 2 });
      if (current.high < prior.low && !bars.slice(i + 1).some(bar => bar.high >= prior.low)) gaps.push({ label: 'Bearish three-bar gap midpoint', price: (current.high + prior.low) / 2 });
    }
    levels.push(...gaps.slice(-3));
    observations.push(gaps.length ? `${gaps.length} three-bar price gap(s) in the last 50 bars have not been fully traversed by subsequent wicks.` : 'No unfilled three-bar gap was found in the last 50 bars.');
  }
  const limitations = ['This is a rules-based review of supplied candles, not AI, a probability estimate or a future price prediction.',
    'Uploaded data is not independently verified. Spread, execution, exchange sessions and volume are not modeled.',
    input.context.trim() ? 'Your fundamental notes are unverified context. Their timing, accuracy and price impact have not been checked.' : 'No verified current news is attached. Fundamental direction cannot be assessed from these candles.'];
  if (now - (last.time + duration) > duration * 3) limitations.push('This is a historical snapshot. The last completed candle is older than three selected periods.');
  if (bars.some((bar, i) => i > 0 && bar.time - bars[i - 1].time !== duration)) limitations.push('Candle spacing differs from the selected timeframe or includes session gaps; check the source and timeframe.');
  return { title: `${input.symbol} · ${input.strategy} study`, source, lastClosedAt: last.time + duration, candlesUsed: bars.length, observations, levels,
    scenarios: [`Upside: a completed close above ${number(high)} would support a range-break study. A return below that level would weaken it.`,
      `Downside: a completed close below ${number(low)} would support a breakdown study. A return above that level would weaken it.`,
      `Range: while closes stay between ${number(low)} and ${number(high)}, study reactions near the boundaries and avoid assuming a breakout.`], limitations };
}
