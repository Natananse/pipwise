import { contractFor, lotQuantity, lotSize } from './contracts';
import { practiceNumber } from './practiceNumber';
import type { Position } from './simulator';

const orderErrorsAm: Record<string, string> = {
  'Check the lot minimum and step.': 'የሎቱን ዝቅተኛ መጠንና ደረጃ ያረጋግጡ።',
  'Select a supported leverage.': 'የተፈቀደ ሌቨሬጅ ይምረጡ።',
  'Add a stop or target for automatic exits.': 'ለራስ-ሰር መዝጊያ የኪሳራ ገደብ ወይም የትርፍ ግብ ያክሉ።',
  'A valid simulated quote is required.': 'ትክክለኛ የልምምድ ዋጋ ያስፈልጋል።',
  'Current prices are required for all open positions.': 'የሁሉም ክፍት ግብይቶች ወቅታዊ ዋጋ ያስፈልጋል።',
  'Insufficient free margin. Reduce the lot size.': 'ነጻ ማርጂን አይበቃም። የሎት መጠኑን ይቀንሱ።',
  'Enter a quantity greater than zero.': 'ከዜሮ በላይ የሆነ መጠን ያስገቡ።',
  'Enter a trade size within the supported range.': 'መጠኑ ከተፈቀደው ወሰን ውጭ ነው። ሌላ መጠን ያስገቡ።',
  'Insufficient virtual funds. Reduce your quantity.': 'የልምምድ ገንዘብዎ አይበቃም። መጠኑን ይቀንሱ።',
  'Stop loss must be below a buy entry or above a sell entry.': 'የኪሳራ ገደቡ ሲገዙ ከመግቢያ ዋጋው በታች፣ ሲሸጡ ደግሞ በላይ መሆን አለበት።',
  'Take profit must be above a buy entry or below a sell entry.': 'የትርፍ ግቡ ሲገዙ ከመግቢያ ዋጋው በላይ፣ ሲሸጡ ደግሞ በታች መሆን አለበት።',
  'Enter a planned loss limit greater than zero or leave it blank.': 'ከዜሮ በላይ የሆነ የኪሳራ ገደብ ያስገቡ ወይም ባዶ ይተዉት።',
  'Could not save this trade. Your positions are unchanged. Check device storage and try again.': 'ግብይቱ አልተቀመጠም። ክፍት ግብይቶችዎ አልተለወጡም። የመሣሪያዎን ማከማቻ አረጋግጠው እንደገና ይሞክሩ።',
};

export function orderError(e: unknown, am: boolean) {
  const message = e instanceof Error ? e.message : 'Could not place this order.';
  return am ? orderErrorsAm[message] ?? 'ግብይቱ አልተሳካም። እንደገና ይሞክሩ።' : message;
}

export function readLots(symbol: string, text: string) {
  const lots = practiceNumber(text);
  try { return { lots, quantity: lotQuantity(symbol, lots) }; }
  catch { return { lots, quantity: NaN }; }
}

// Keep the original quantity visible even for legacy sizes below today's minimum.
export function positionSize(p: Pick<Position, 'symbol' | 'quantity' | 'lots' | 'leverage'>, am = false) {
  const lots = p.lots ?? lotSize(p.symbol, p.quantity);
  const value = Number(lots.toPrecision(12));
  return value + (am ? ' ሎት · ' : value === 1 ? ' lot · ' : ' lots · ') +
    p.quantity + (am ? ' አሃድ · ' : ' units · ') + '1:' + (p.leverage ?? 1);
}

export function exitLabel(p: Position, am = false) {
  switch (p.exitReason) {
    case 'stop-loss': return am ? 'ራስ-ሰር የኪሳራ ማቆሚያ' : 'Automatic stop loss';
    case 'take-profit': return am ? 'ራስ-ሰር የትርፍ ግብ' : 'Automatic take profit';
    case 'stop-out': return am ? 'በማርጂን እጥረት ተዘግቷል' : 'Margin stop-out';
    case 'manual': return am ? 'በእጅ ተዘግቷል' : 'Manual close';
    default: return am ? 'የመዝጊያ ምክንያት አልተቀመጠም' : 'Exit reason not recorded';
  }
}

export function contractLabel(symbol: string, am: boolean) {
  const { unitsPerLot, minLots, step } = contractFor(symbol);
  const unit = symbol === 'WTI/USD' ? (am ? 'በርሜል' : 'barrels')
    : symbol === 'XAU/USD' ? (am ? 'ትሮይ አውንስ' : 'troy oz')
    : symbol === 'SPX/USD' ? (am ? 'ዶላር በነጥብ' : 'USD per point') : symbol.split('/')[0];
  const size = unitsPerLot.toLocaleString('en-US') + ' ' + unit;
  return am ? '1 ሎት = ' + size + ' · ዝቅተኛ ' + minLots + ' · ደረጃ ' + step
    : '1 lot = ' + size + ' · Min ' + minLots + ' · Step ' + step;
}

export const marginRule = (am: boolean) => am
  ? 'የሂሳብ ዋጋ ÷ የተያዘ ማርጂን 100% ወይም ከዚያ በታች ሲሆን ማስጠንቀቂያ ይታያል። 50% ወይም ከዚያ በታች ሲሆን ከ1:1 በላይ የሆኑ ግብይቶች ከቆየው ጀምሮ ከ50% እስኪበልጥ ድረስ ይዘጋሉ።'
  : 'A warning appears when equity falls to 100% of used margin. At 50% or below, the simulator closes leveraged trades oldest first until the level exceeds 50% or no leveraged trades remain.';

export const automaticRule = (am: boolean) => am
  ? 'ዋጋው ገደቡን ሲነካ ወይም ሲያልፍ በመጀመሪያው የልምምድ ዋጋ ይዘጋል። የዋጋ ዝላይ ኪሳራውን ሊጨምር ይችላል። ዋጋ በንቁ የልምምድ ማያዎች ላይ በየሰከንዱ ይቀየራል። ሲቆም ወይም መተግበሪያው ከጀርባ ሲሆን ዋጋ አይቀየርም።'
  : 'The first simulated quote to reach or cross a level closes the trade at that quote. Gaps can increase losses. Quotes advance each second on active practice screens or while a virtual challenge has open positions and freeze when paused or in the background.';
