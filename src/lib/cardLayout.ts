import { publicPuzzle } from './puzzles';

export type CardShape = 'portrait' | 'square';
export const dimensions = (shape: CardShape) => ({ width: 1080, height: shape === 'portrait' ? 1920 : 1080 });

/** Deliberately conservative text widths keep the same artwork usable without a downloaded font. */
export function textWidth(text: string, size: number) {
  return Array.from(text).reduce((w, char) => w + size *
    (/[MW@%—]/.test(char) ? 1.02 : /[il.I ,:!|]/.test(char) ? .35 : /[A-Z]/.test(char) ? .78 : .644), 0);
}
export function wrap(text: string, size: number, limit: number) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let current = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = current ? current + ' ' + word : word;
      if (current && textWidth(candidate,size) > limit) { lines.push(current); current = word; }
      else current = candidate;
    }
    lines.push(current);
  }
  return lines;
}
export const fileName = (code: string, shape: CardShape) => 'PipWise-' + publicPuzzle(code).id + '-' + shape + '.png';
export function cardLayout(code: string, shape: CardShape) {
  const p = publicPuzzle(code);
  const tall = shape === 'portrait';
  const { height, width } = dimensions(shape);
  const inset = 72;
  const space = width - 2 * inset;
  const titleSize = tall ? 62 : 46;
  const detailSize = tall ? 39 : 30;
  const title = wrap(p.question,titleSize,space);
  const facts = wrap(p.facts,detailSize,space);
  const titleStart = tall ? 262 : 175;
  const factsStart = titleStart + title.length * titleSize * 1.2 + (tall ? 28 : 4);
  const graphTop = factsStart + facts.length * detailSize * 1.24 + (tall ? 60 : 5);
  const optionHeight = tall ? 126 : 74;
  const optionGap = tall ? 22 : 10;
  const optionsStart = height - (tall ? 242 : 154) - (optionHeight + optionGap) * p.options.length;
  const graphBottom = optionsStart - (tall ? 164 : 86);
  const options = p.options.map((label,i) => {
    const size = Math.min(tall ? 42 : 33, Math.floor((space-145) / textWidth(label,1)));
    return { label, letter: String.fromCharCode(65+i), size, y: optionsStart + i * (optionHeight+optionGap) };
  });
  const min = Math.min(...p.chart.values), max = Math.max(...p.chart.values);
  const points = p.chart.values.map((v,i) => ({
    x: p.chart.range ? width/2 : inset + 20 + i * (space-40) / (p.chart.values.length-1),
    y: graphBottom - (v-min) / (max-min || 1) * (graphBottom-graphTop),
  }));
  return { p, title, facts, titleSize, detailSize, titleStart, factsStart, graphTop, graphBottom, inset, space, width, height, optionHeight, options, points, tall };
}
/** Check the PNG signature and IHDR. The iOS renderer can return a scaled bitmap. */
export function pngSize(base64: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const text = base64.slice(0,48).replace(/\s/g,'');
  if (!text.startsWith('iVBORw0KGgo') || text.length < 32) throw new Error('Invalid PNG data');
  const bytes: number[] = [];
  let buffer = 0, bits = 0;
  for (const c of text.slice(0,32)) {
    const n = alphabet.indexOf(c);
    if (n < 0) throw new Error('Invalid PNG bytes');
    buffer = (buffer << 6) | n;
    bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >>> bits) & 255); }
  }
  return { width: (bytes[18] << 8) + bytes[19], height: (bytes[22] << 8) + bytes[23] };
}
