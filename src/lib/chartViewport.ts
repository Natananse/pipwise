/** Fractional candle indices; the first and last centers span count - 1. */
export type ChartViewport = { start: number; count: number };
export type ChartPlotRect = { left: number; top: number; width: number; height: number };
export type ChartCandle = { time: number; open: number; high: number; low: number; close: number };
export type ChartLayout = { left: number; top: number; width: number; height: number; precision: number; replay?: boolean };

/** A cached, contiguous OHLC interval, including ordered line/average extrema. */
export type ChartBucket = {
  start: number; end: number; open: number; close: number; high: number; low: number;
  minClose: number; maxClose: number; minCloseIndex: number; maxCloseIndex: number;
  firstAverageIndex: number; lastAverageIndex: number;
  minAverage: number; maxAverage: number; minAverageIndex: number; maxAverageIndex: number;
};
export type PreparedChartData = {
  candles: readonly ChartCandle[];
  averages: readonly (number | null)[];
  levels: readonly (readonly ChartBucket[])[];
};
export type ChartGeometry = {
  linePath: string; areaPath: string; averagePath: string;
  upBodyPath: string; downBodyPath: string; upWickPath: string; downWickPath: string;
  low: number; high: number; spacing: number; candleWidth: number; renderedBars: number;
  sourceStart: number; sourceEnd: number; lastIndex: number; lastX: number; lastY: number;
};

function finite(value: number, fallback: number): number {
  'worklet';
  return Number.isFinite(value) ? value : fallback;
}

function dataLength(length: number): number {
  'worklet';
  return Math.max(0, Math.floor(finite(length, 0)));
}

function bound(value: number, low: number, high: number): number {
  'worklet';
  return Math.max(low, Math.min(high, value));
}

/** Preserve the inspected data position when the same plot changes its pixel rectangle. */
export function reprojectInspection(inspection: { active: boolean; x: number; y: number }, previous: ChartPlotRect, next: ChartPlotRect): { active: boolean; x: number; y: number } {
  'worklet';
  if (!inspection.active) return inspection;
  if (!Number.isFinite(previous.left) || !Number.isFinite(previous.top) || !Number.isFinite(next.left) || !Number.isFinite(next.top) || !Number.isFinite(previous.width) || previous.width <= 0 || !Number.isFinite(next.width) || next.width <= 0) return { ...inspection, active: false };
  const ratio = bound((finite(inspection.x, previous.left) - previous.left) / previous.width, 0, 1);
  const vertical = previous.height > 0 && next.height > 0 && Number.isFinite(previous.height) && Number.isFinite(next.height);
  const y = vertical ? next.top + bound((finite(inspection.y, previous.top) - previous.top) / previous.height, 0, 1) * next.height : inspection.y;
  return { active: true, x: next.left + ratio * next.width, y };
}

export const minimumChartBars = 12;

export function clampViewport(viewport: ChartViewport, length: number): ChartViewport {
  'worklet';
  const total = dataLength(length);
  if (!total) return { start: 0, count: 0 };
  const count = bound(finite(viewport.count, Math.min(minimumChartBars, total)), Math.min(minimumChartBars, total), total);
  return { start: bound(finite(viewport.start, 0), 0, total - count), count };
}

export function initialViewport(length: number, preferred = 80): ChartViewport {
  'worklet';
  const total = dataLength(length);
  const viewport = clampViewport({ start: 0, count: preferred }, total);
  return { start: total - viewport.count, count: viewport.count };
}

/** Keep the same candle under a stationary tap or a moving pinch midpoint. */
export function zoomViewport(viewport: ChartViewport, scale: number, anchorRatio: number, length: number, nextRatio = anchorRatio): ChartViewport {
  'worklet';
  const current = clampViewport(viewport, length);
  if (current.count <= 1 || !Number.isFinite(scale) || scale <= 0) return current;
  const ratio = bound(finite(anchorRatio, 0.5), 0, 1);
  const next = clampViewport({ start: 0, count: 1 + (current.count - 1) / scale }, length);
  const anchor = current.start + ratio * (current.count - 1);
  return clampViewport({ start: anchor - bound(finite(nextRatio, ratio), 0, 1) * (next.count - 1), count: next.count }, length);
}

export function panViewport(viewport: ChartViewport, translationX: number, plotWidth: number, length: number): ChartViewport {
  'worklet';
  const current = clampViewport(viewport, length);
  if (!Number.isFinite(plotWidth) || plotWidth <= 0 || !Number.isFinite(translationX)) return current;
  return clampViewport({ start: current.start - translationX / plotWidth * Math.max(0, current.count - 1), count: current.count }, length);
}

/** A fraction of the plot height. Keep room to recover the chart with a short drag. */
export function panPriceScale(offset: number, changeY: number, height: number): number {
  'worklet';
  return bound(finite(offset, 0) + (Number.isFinite(height) && height > 0 ? finite(changeY, 0) / height : 0), -0.35, 0.35);
}

/** Use candle centers inside the clamped viewport for inspection and labels.
 * Allow the same rounding tolerance as the chart's live-edge controls. */
export function visibleCandleIndex(view: ChartViewport, ratio: number): number {
  'worklet';
  if (!view.count) return -1;
  const span = view.count - 1;
  return bound(Math.round(view.start + ratio * span), Math.ceil(view.start - 1e-6), Math.floor(view.start + span + 1e-6));
}

/** Inclusive start / exclusive end, with neighboring points for clipped lines. */
export function visibleWindow(viewport: ChartViewport, length: number, overscan = 2): { start: number; end: number } {
  'worklet';
  const total = dataLength(length);
  const current = clampViewport(viewport, total);
  if (!total) return { start: 0, end: 0 };
  const extra = Math.max(0, Math.floor(finite(overscan, 0)));
  return {
    start: Math.max(0, Math.floor(current.start) - extra),
    end: Math.min(total, Math.ceil(current.start + current.count) + extra),
  };
}

function mergeBuckets(first: ChartBucket, last: ChartBucket): ChartBucket {
  'worklet';
  const minClose = first.minClose <= last.minClose ? first : last;
  const maxClose = first.maxClose >= last.maxClose ? first : last;
  const minAverage = first.minAverage <= last.minAverage ? first : last;
  const maxAverage = first.maxAverage >= last.maxAverage ? first : last;
  return {
    start: first.start, end: last.end, open: first.open, close: last.close,
    high: Math.max(first.high, last.high), low: Math.min(first.low, last.low),
    minClose: minClose.minClose, maxClose: maxClose.maxClose,
    minCloseIndex: minClose.minCloseIndex, maxCloseIndex: maxClose.maxCloseIndex,
    firstAverageIndex: first.firstAverageIndex >= 0 ? first.firstAverageIndex : last.firstAverageIndex,
    lastAverageIndex: last.lastAverageIndex >= 0 ? last.lastAverageIndex : first.lastAverageIndex,
    minAverage: minAverage.minAverage, maxAverage: maxAverage.maxAverage,
    minAverageIndex: minAverage.minAverageIndex, maxAverageIndex: maxAverage.maxAverageIndex,
  };
}

/** Build once when source data changes, never inside a gesture-frame callback. */
export function prepareChartData(source: readonly ChartCandle[], forming = false): PreparedChartData {
  'worklet';
  const candles: ChartCandle[] = [];
  const averages: (number | null)[] = [];
  const base: ChartBucket[] = [];
  let sum = 0;
  for (let index = 0; index < source.length; index += 1) {
    const raw = source[index];
    const close = finite(raw.close, index ? candles[index - 1].close : 0);
    const open = finite(raw.open, close);
    const high = Math.max(finite(raw.high, close), open, close);
    const low = Math.min(finite(raw.low, close), open, close);
    candles.push({ time: finite(raw.time, index), open, high, low, close });
    sum += close;
    if (index >= 7) sum -= candles[index - 7].close;
    const average = index >= 6 && (!forming || index < source.length - 1) ? sum / 7 : null;
    averages.push(average);
    base.push({
      start: index, end: index + 1, open, close, high, low,
      minClose: close, maxClose: close, minCloseIndex: index, maxCloseIndex: index,
      firstAverageIndex: average === null ? -1 : index, lastAverageIndex: average === null ? -1 : index,
      minAverage: average === null ? Infinity : average, maxAverage: average === null ? -Infinity : average,
      minAverageIndex: average === null ? -1 : index, maxAverageIndex: average === null ? -1 : index,
    });
  }
  const levels: ChartBucket[][] = [base];
  let previous = base;
  while (previous.length > 1) {
    const next: ChartBucket[] = [];
    for (let index = 0; index < previous.length; index += 2) {
      next.push(index + 1 < previous.length ? mergeBuckets(previous[index], previous[index + 1]) : previous[index]);
    }
    levels.push(next);
    previous = next;
  }
  return { candles, averages, levels };
}

/** Exact arbitrary interval from the cached hierarchy, O(log(length)) work. */
function rangeBucket(prepared: PreparedChartData, start: number, end: number): ChartBucket {
  'worklet';
  let cursor = start;
  let result: ChartBucket | null = null;
  while (cursor < end) {
    let level = 0;
    let stride = 1;
    while (level + 1 < prepared.levels.length && cursor % (stride * 2) === 0 && cursor + stride * 2 <= end) {
      level += 1;
      stride *= 2;
    }
    const bucket = prepared.levels[level][Math.floor(cursor / stride)];
    result = result === null ? bucket : mergeBuckets(result, bucket);
    cursor += stride;
  }
  // Callers only ask for nonempty, clamped intervals.
  return result as ChartBucket;
}

function coordinate(value: number): number {
  'worklet';
  return Math.round(value * 1000) / 1000;
}

function projectX(index: number, viewport: ChartViewport, layout: ChartLayout): number {
  'worklet';
  return layout.left + (viewport.count > 1 ? (index - viewport.start) / (viewport.count - 1) : 0.5) * layout.width;
}

function projectY(value: number, low: number, high: number, layout: ChartLayout): number {
  'worklet';
  return layout.top + (high - value) / (high - low) * layout.height;
}

function orderedSamples(first: number, minimum: number, maximum: number, last: number): number[] {
  'worklet';
  const middleFirst = Math.min(minimum, maximum);
  const middleLast = Math.max(minimum, maximum);
  const candidates = [first, middleFirst, middleLast, last];
  const result: number[] = [];
  for (let index = 0; index < candidates.length; index += 1) {
    const point = candidates[index];
    if (point >= 0 && (result.length === 0 || point > result[result.length - 1])) result.push(point);
  }
  return result;
}

/**
 * Bounded paths share one fractional projection. Clip paths to layout in the SVG.
 * At most budget OHLC bars and 4 * budget points per continuous line are emitted;
 * exact cached interval aggregation avoids rescanning the full source on frames.
 */
export function buildChartGeometry(prepared: PreparedChartData, viewport: ChartViewport, inputLayout: ChartLayout, average: boolean, budget = 160, priceOffset = 0, mode: 'Line' | 'Candles' | 'Both' = 'Both'): ChartGeometry {
  'worklet';
  const length = prepared.candles.length;
  const current = clampViewport(viewport, length);
  const source = visibleWindow(current, length, 0);
  const layout: ChartLayout = {
    left: finite(inputLayout.left, 0), top: finite(inputLayout.top, 0),
    width: Math.max(0, finite(inputLayout.width, 0)), height: Math.max(0, finite(inputLayout.height, 0)),
    precision: bound(Math.floor(finite(inputLayout.precision, 2)), 0, 12),
  };
  const result: ChartGeometry = {
    linePath: '', areaPath: '', averagePath: '', upBodyPath: '', downBodyPath: '', upWickPath: '', downWickPath: '',
    low: 0, high: 1, spacing: 0, candleWidth: 0, renderedBars: 0,
    sourceStart: source.start, sourceEnd: source.end, lastIndex: -1, lastX: 0, lastY: 0,
  };
  if (!length || !layout.width || !layout.height) return result;
  const range = rangeBucket(prepared, source.start, source.end);
  const span = Math.max(range.high - range.low, Math.pow(10, -layout.precision) * 4);
  // Equal or nearly equal prices still need distinct, correctly rounded axis ticks.
  const center = (range.high + range.low) / 2;
  result.low = center - span * 0.58;
  result.high = center + span * 0.58;
  // The continuity window includes a neighbor outside a fractional right edge.
  // Mark the final candle center actually inside the viewport, not that neighbor.
  const lastIndex = visibleCandleIndex(current, 1);
  if (priceOffset) {
    // Shift every layer through the same scale. Never lose the last price offscreen.
    const last = prepared.candles[lastIndex].close;
    const extent = result.high - result.low;
    const shift = bound(panPriceScale(priceOffset, 0, 1) * extent,
      last - result.high + 0.06 * extent, last - result.low - 0.06 * extent);
    result.low += shift;
    result.high += shift;
  }
  result.lastIndex = lastIndex;
  result.lastX = projectX(lastIndex, current, layout);
  result.lastY = projectY(prepared.candles[lastIndex].close, result.low, result.high, layout);

  const render = visibleWindow(current, length, 2);
  const renderLength = render.end - render.start;
  const limit = bound(Math.floor(finite(budget, 160)), 1, 512);
  const bucketCount = Math.min(renderLength, limit);
  const rawSpacing = layout.width / Math.max(1, current.count - 1);
  result.spacing = rawSpacing * Math.max(1, Math.floor(renderLength / bucketCount));
  // Replay uses filled bodies without an outline. Leave Trade and its gesture projection unchanged.
  result.candleWidth = Math.min(inputLayout.replay ? 10 : 16, result.spacing * 0.62);
  result.renderedBars = bucketCount;
  let firstLineX = 0;
  let lastLineX = 0;
  for (let index = 0; index < bucketCount; index += 1) {
    const start = render.start + Math.floor(index * renderLength / bucketCount);
    const end = render.start + Math.floor((index + 1) * renderLength / bucketCount);
    const bucket = rangeBucket(prepared, start, end);
    if (mode !== 'Line') {
      const x = coordinate(projectX((start + end - 1) / 2, current, layout));
      const openY = coordinate(projectY(bucket.open, result.low, result.high, layout));
      const closeY = coordinate(projectY(bucket.close, result.low, result.high, layout));
      const highY = coordinate(projectY(bucket.high, result.low, result.high, layout));
      const lowY = coordinate(projectY(bucket.low, result.low, result.high, layout));
      const left = coordinate(x - result.candleWidth / 2);
      const right = coordinate(x + result.candleWidth / 2);
      // Thin bodies and dojis straddle their actual price instead of extending below it.
      const half = Math.max(Math.min(inputLayout.replay ? 0.5 : 0.65, layout.height / 2), Math.abs(openY - closeY) / 2);
      const top = coordinate((openY + closeY) / 2 - half);
      const bottom = coordinate((openY + closeY) / 2 + half);
      const body = `M${left},${top}L${right},${top}L${right},${bottom}L${left},${bottom}Z`;
      const wick = `M${x},${highY}L${x},${lowY}`;
      if (bucket.close >= bucket.open) { result.upBodyPath += body; result.upWickPath += wick; }
      else { result.downBodyPath += body; result.downWickPath += wick; }
    }
    if (mode !== 'Candles') {
      const closePoints = orderedSamples(bucket.start, bucket.minCloseIndex, bucket.maxCloseIndex, bucket.end - 1);
      for (let point = 0; point < closePoints.length; point += 1) {
        const sourceIndex = closePoints[point];
        const pointX = coordinate(projectX(sourceIndex, current, layout));
        const pointY = coordinate(projectY(prepared.candles[sourceIndex].close, result.low, result.high, layout));
        if (!result.linePath) firstLineX = pointX;
        lastLineX = pointX;
        result.linePath += `${result.linePath ? 'L' : 'M'}${pointX},${pointY}`;
      }
    }
    if (average && bucket.firstAverageIndex >= 0) {
      const averagePoints = orderedSamples(bucket.firstAverageIndex, bucket.minAverageIndex, bucket.maxAverageIndex, bucket.lastAverageIndex);
      for (let point = 0; point < averagePoints.length; point += 1) {
        const sourceIndex = averagePoints[point];
        const value = prepared.averages[sourceIndex] as number;
        result.averagePath += `${result.averagePath ? 'L' : 'M'}${coordinate(projectX(sourceIndex, current, layout))},${coordinate(projectY(value, result.low, result.high, layout))}`;
      }
    }
  }
  if (result.linePath) result.areaPath = `${result.linePath}L${lastLineX},${coordinate(layout.top + layout.height)}L${firstLineX},${coordinate(layout.top + layout.height)}Z`;
  return result;
}
