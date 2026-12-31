// Preserve the stable English labels stored by the public puzzle bank.
const amharic: Readonly<Record<string, string>> = {
  Fees: 'ክፍያዎች', 'Reserved cash': 'የተያዘ ገንዘብ', 'Win rate': 'የአሸናፊ ግብይቶች ድርሻ', Waiting: 'ማረጋገጫን መጠበቅ',
  'Daily floor': 'የዕለቱ ዝቅተኛ የሂሳብ ገደብ', Equity: 'የሂሳብ ወቅታዊ ዋጋ', Direction: 'የዋጋ አቅጣጫ', 'Position size': 'የግብይት መጠን',
  Candles: 'የዋጋ ሻማዎች', 'Missing marks': 'ያልተገኙ ዋጋዎች', 'Manual exits': 'ግብይትን በእጅ መዝጋት', Drawdown: 'ከከፍተኛው ዋጋ የታየ ቅናሽ',
  Bias: 'አድልዎ', Review: 'ግምገማ', 'Fee basis': 'ክፍያ የሚሰላበት መጠን', 'Profit factor': 'የትርፍና የኪሳራ ጥምርታ',
  'FX conversion': 'የምንዛሬ ልወጣ', Timeframes: 'የጊዜ ክፍሎች', Wicks: 'የሻማ ጥላዎች', Gaps: 'የዋጋ ክፍተቶች',
  'Intrabar order': 'በአንድ ሻማ ውስጥ የዋጋ ቅደም ተከተል', 'Risk budget': 'የኪሳራ ገደብ', 'Risk and reward': 'ስጋትና ትርፍ',
  'Moving average': 'ተንቀሳቃሽ አማካይ', Expectancy: 'የሚጠበቅ አማካይ ውጤት', 'Sample size': 'የናሙና መጠን',
  'Replay discipline': 'በድጋሚ ትዕይንት ላይ ዕቅድን መከተል', 'Breakout rule': 'ዋጋ ከክልሉ ሲወጣ የሚከተሉት ደንብ',
  'False breakout': 'የውሸት መሻገር', 'Stop direction': 'የኪሳራ ማቆሚያ አቅጣጫ', Pips: 'ፒፖች',
  'Available funds': 'የሚገኝ ገንዘብ', 'Trade review': 'የግብይት ግምገማ',
  'Spotted both fees': 'ሁለቱንም ክፍያዎች ለይተዋል', 'Waited for confirmation': 'ማረጋገጫ ጠብቀዋል',
  'First manual close': 'የመጀመሪያውን ግብይት በእጅ ዘግተዋል', 'First review': 'የመጀመሪያ ግምገማ',
  'Kept my plan · self-reported': 'ዕቅዴን ተከትያለሁ · በራሴ ግምገማ',
};
export const learningLabel = (text: string, am: boolean) => am && Object.hasOwn(amharic, text) ? amharic[text] : text;
