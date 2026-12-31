import type { ComponentProps } from 'react';
import type { Icon } from '../components/design';

export type Lesson = {
  id: string; title: string; category: string; chapterId: string; minutes: number;
  icon: ComponentProps<typeof Icon>['name']; description: string; content: string[];
  question: string; answers: string[]; correct: number;
};
export type LessonChapter = { id: string; title: string; category: string; color: string; icon: ComponentProps<typeof Icon>['name']; lessonIds: string[] };

/** Shuffle once per opening. Selection and grading always use the original answer index. */
export function startQuiz(lesson: Lesson, random = Math.random) {
  const order = lesson.answers.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { lesson, order };
}

/** Original lessons keep their IDs so saved completion and bookmarks remain valid. */
export const lessons: Lesson[] = [
  {
    "id": "why-people-trade",
    "title": "Why People Trade",
    "category": "Foundations",
    "chapterId": "why-trade",
    "minutes": 2,
    "icon": "flag-outline",
    "description": "Write down one learning goal that you can measure without relying on profit.",
    "content": [
      "Markets bring together people with different needs. A business may exchange currencies to pay a supplier, an investor may hold an asset for years, and a speculator may seek a shorter-term price change. Their different purposes help explain why buying and selling can happen at the same price.",
      "Write down one learning goal that you can measure without relying on profit."
    ],
    "question": "A company buys euros solely to settle a supplier’s invoice. What explains this trade?",
    "answers": [
      "It expects the euro to rise",
      "It owes a payment in euros",
      "It expects the dollar to rise"
    ],
    "correct": 1
  },
  {
    "id": "realistic-expectations",
    "title": "What a practice win tells you",
    "category": "Foundations",
    "chapterId": "why-trade",
    "minutes": 1,
    "icon": "flag-outline",
    "description": "Measure whether you followed a clear plan as well as the result.",
    "content": [
      "Trading results are uncertain. Returns depend on price changes, position size, costs, and the decisions made along the way. A winning week is not evidence of a dependable income, and a simulator cannot reproduce every condition of a live market.",
      "Measure whether you followed a clear plan as well as the result."
    ],
    "question": "A practice account earned $80 last week. What can you conclude?",
    "answers": [
      "Next week’s expected income is $80",
      "The account gained $80 that week",
      "The strategy will earn $80 in live trading"
    ],
    "correct": 1
  },
  {
    "id": "practice-first",
    "title": "Start with Practice",
    "category": "Foundations",
    "chapterId": "why-trade",
    "minutes": 1,
    "icon": "flag-outline",
    "description": "Make your first goal to explain an order before placing it.",
    "content": [
      "A virtual account lets you practice entering and closing orders without depositing money. Before each order, record your reasoning and chosen quantity. A history that includes mistakes gives you something concrete to review.",
      "Make your first goal to explain an order before placing it."
    ],
    "question": "Which use of a virtual account helps you learn from mistakes?",
    "answers": [
      "Record the plan and compare it with the result",
      "Reset the balance whenever an order loses",
      "Judge the plan by the most profitable order"
    ],
    "correct": 0
  },
  {
    "id": "participants",
    "title": "Who Is on the Other Side?",
    "category": "Foundations",
    "chapterId": "why-trade",
    "minutes": 1,
    "icon": "flag-outline",
    "description": "Separate observable price behavior from stories about why it happened.",
    "content": [
      "Banks, businesses, funds and individuals can trade for different reasons. A candle summarizes the prices in its data source. It can show a rise from open to close, but it cannot tell you who placed an order or why.",
      "Separate observable price behavior from stories about why it happened."
    ],
    "question": "A candle closes above its open. What does the chart tell you?",
    "answers": [
      "The interval ended higher than it began",
      "A bank bought the asset during that interval",
      "The buyers expect the next candle to rise"
    ],
    "correct": 0
  },
  {
    "id": "forex",
    "title": "Your First Look at Forex",
    "category": "Foundations",
    "chapterId": "why-trade",
    "minutes": 1,
    "icon": "flag-outline",
    "description": "Describe a pair in one sentence before opening its chart.",
    "content": [
      "The first currency in EUR/USD is the base, the euro. The second is the quote, the US dollar. A rate of 1.08 means one euro is worth 1.08 US dollars. Buying the pair exchanges dollars for euros. Selling it exchanges euros for dollars.",
      "Describe a pair in one sentence before opening its chart."
    ],
    "question": "At EUR/USD 1.08, what is one euro worth at that rate?",
    "answers": [
      "0.93 US dollars",
      "1.00 US dollar",
      "1.08 US dollars"
    ],
    "correct": 2
  },
  {
    "id": "base-quote",
    "title": "Base and Quote Currencies",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Use the pair order when explaining a price move.",
    "content": [
      "Read currency pairs from left to right. The base comes first and the quote comes second. The rate gives units of the quote currency per unit of the base. If EUR/USD rises, one euro buys more dollars at the new rate.",
      "Use the pair order when explaining a price move."
    ],
    "question": "Which currency is the base in USD/JPY?",
    "answers": [
      "The Japanese yen",
      "It depends on trade direction",
      "The US dollar"
    ],
    "correct": 2
  },
  {
    "id": "bid-ask",
    "title": "Two Prices, One Market",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 2,
    "icon": "globe-outline",
    "description": "Compare a two-sided market quote with the single simulated price in Trade.",
    "content": [
      "A buyer quotes a bid and a seller quotes an ask. A trader accepting a seller’s offer buys at the ask. A trader accepting a buyer’s offer sells at the bid. PipWise uses one moving simulated quote for both directions, with no bid–ask spread. Legacy fixed positions keep their previous marks. Practice receives no live exchange order book.",
      "Compare a two-sided market quote with the single simulated price in Trade."
    ],
    "question": "A two-sided quote has a bid of 1.08 and an ask of 1.09. Which is the seller’s offer?",
    "answers": [
      "1.08",
      "1.085",
      "1.09"
    ],
    "correct": 2
  },
  {
    "id": "spreads",
    "title": "Understand the Spread",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Record the pricing assumptions used in any practice result.",
    "content": [
      "Subtract the bid from the ask to measure the spread. In a two-sided market, buying at the ask and selling immediately at the unchanged bid costs one spread per unit, before other fees. The spread can vary with liquidity and market conditions.",
      "Record the pricing assumptions used in any practice result."
    ],
    "question": "The bid is $79.98 and the ask is $80.03. What is the spread?",
    "answers": [
      "$0.01",
      "$0.05",
      "$0.03"
    ],
    "correct": 1
  },
  {
    "id": "pips",
    "title": "Small Moves and Pips",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Check the instrument’s quote precision before describing a move.",
    "content": [
      "For EUR/USD, one pip is 0.0001. For USD/JPY, one pip is 0.01. The extra decimal on these charts shows tenths of a pip. Divide a price change by the pip size to count pips. A move’s dollar value also depends on quantity and any currency conversion.",
      "Check the instrument’s quote precision before describing a move."
    ],
    "question": "EUR/USD rises from 1.08200 to 1.08250. How many full pips is that?",
    "answers": [
      "5 pips",
      "50 pips",
      "0.5 pips"
    ],
    "correct": 0
  },
  {
    "id": "long-short",
    "title": "Long and Short",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Explain which price change would hurt your chosen practice direction.",
    "content": [
      "Before costs, a long gains on a price rise and a short gains on a fall. Either trade can lose money after costs. PipWise applies the same margin and fee rules in both directions.",
      "Explain which price change would hurt your chosen practice direction."
    ],
    "question": "A short opens at $80. Which exit gives a profit before fees?",
    "answers": [
      "$80.00",
      "$80.50",
      "$79.50"
    ],
    "correct": 2
  },
  {
    "id": "notional",
    "title": "The Size Behind the Trade",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Estimate the reserved amount before confirming a virtual order.",
    "content": [
      "Multiply price by quantity in units to get the trade’s value in the quote currency. For USD/JPY, base units already represent dollars. At 1:1 those dollars equal the margin. Convert yen gains or losses at the current or exit rate.",
      "Estimate the reserved amount before confirming a virtual order."
    ],
    "question": "At 1:1, you trade 1,000 USD/JPY units at 150 yen per dollar. How much does PipWise reserve before fees?",
    "answers": [
      "$150,000",
      "$150",
      "$1,000"
    ],
    "correct": 2
  },
  {
    "id": "contract-size",
    "title": "Units, Lots, and Contracts",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Read a platform’s instrument specification before comparing quantities.",
    "content": [
      "PipWise takes an order size in lots and records its quantity in units. One forex lot represents 100,000 units of the base currency. The minimum 0.01 lot of EUR/USD equals €1,000. Gold, oil, bitcoin and the index each have their own simulated contract. Check the definition for your market.",
      "Read a platform’s instrument specification before comparing quantities."
    ],
    "question": "What does a saved quantity of 500 units in an older PipWise EUR/USD order represent?",
    "answers": [
      "500 euros",
      "500 US dollars",
      "500 standard forex lots"
    ],
    "correct": 0
  },
  {
    "id": "liquidity",
    "title": "Why Liquidity Matters",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 2,
    "icon": "globe-outline",
    "description": "Identify which live-market frictions your practice environment omits.",
    "content": [
      "Liquidity describes how easily you can trade a quantity near the current price. With few orders available, a large order may fill in parts at different prices and spreads may widen. The moving PipWise demo does not model an order book or partial fills. Prices are synthetic, with separate marks for legacy fixed positions. They do not represent live exchange liquidity.",
      "Identify which live-market frictions your practice environment omits."
    ],
    "question": "What can happen if there are few orders near the current price?",
    "answers": [
      "A large order must fill at the last price",
      "A large order may fill at several prices",
      "The bid and ask must move closer together"
    ],
    "correct": 1
  },
  {
    "id": "volatility",
    "title": "Movement Is Not Direction",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Write one observation about movement size and another about direction.",
    "content": [
      "Volatility describes how much prices or returns vary. Even when the final price is close to the opening price, the market may have swung sharply in between. A volatility measure alone gives no forecast of direction.",
      "Write one observation about movement size and another about direction."
    ],
    "question": "A price swings sharply and finishes near its opening level. What can that illustrate?",
    "answers": [
      "Low variation because the net change is small",
      "High variation with little net change",
      "A steady rise throughout the interval"
    ],
    "correct": 1
  },
  {
    "id": "market-hours",
    "title": "Sessions and Market Hours",
    "category": "Foundations",
    "chapterId": "market-basics",
    "minutes": 1,
    "icon": "globe-outline",
    "description": "Check the market’s calendar before interpreting an apparent gap.",
    "content": [
      "Instruments have different trading schedules. Forex activity varies through regional sessions, equities have exchange calendars, and some crypto venues operate continuously. Holidays, maintenance, and daylight-saving changes can affect availability. Check the relevant venue rather than assuming every market follows your local clock.",
      "Check the market’s calendar before interpreting an apparent gap."
    ],
    "question": "Which schedule should you check before treating a blank interval as missing data?",
    "answers": [
      "The calendar for that market and venue",
      "The business hours of your local bank",
      "The schedule for another asset in your watchlist"
    ],
    "correct": 0
  },
  {
    "id": "candles",
    "title": "The Story in a Candle",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Identify open, high, low, and close on one sample candle.",
    "content": [
      "Each candlestick summarizes one interval. The first and last prices form the open and close. The body spans those two prices. The high and low are the largest and smallest prices seen. Wicks show any part of that range outside the body. The current candle can still change.",
      "Identify open, high, low, and close on one sample candle."
    ],
    "question": "A candle opens at 100, peaks at 106, falls to 98 and closes at 103. Which prices bound its body?",
    "answers": [
      "100 and 103",
      "98 and 106",
      "103 and 106"
    ],
    "correct": 0
  },
  {
    "id": "timeframes",
    "title": "One Market, Many Timeframes",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Compare two timeframes while keeping the symbol unchanged.",
    "content": [
      "To combine five complete one-minute candles into a five-minute candle, start at the five-minute boundary. Use the first open, the highest high, the lowest low and the last close. For the same source and update time, changing the interval changes the grouping but leaves the latest price unchanged.",
      "Compare two timeframes while keeping the symbol unchanged."
    ],
    "question": "Five aligned one-minute candles have highs of 102, 105, 104, 101 and 103. What is the five-minute high?",
    "answers": [
      "103",
      "105",
      "102"
    ],
    "correct": 1
  },
  {
    "id": "chart-types",
    "title": "Line, Area, or Candles?",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 2,
    "icon": "stats-chart-outline",
    "description": "Use the same series to compare a line chart with candles.",
    "content": [
      "A line chart commonly connects a selected price such as each interval’s close. Candlesticks include open, high, low, and close. An area fill adds presentation rather than another forecast. Choose a chart form that exposes the information relevant to your observation.",
      "Use the same series to compare a line chart with candles."
    ],
    "question": "A closing-price line connects two equal closes. What can a candle reveal that the line omits?",
    "answers": [
      "The exact time of every price change",
      "A higher price reached during the interval",
      "The order in which the high and low occurred"
    ],
    "correct": 1
  },
  {
    "id": "candle-body",
    "title": "Read the Candle Body",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Describe a large body without predicting the next interval.",
    "content": [
      "The body size is the absolute difference between the open and close. A close above the open makes a rising candle. A lower close makes a falling one. Equal prices give a body of zero, even if the high and low are far apart.",
      "Describe a large body without predicting the next interval."
    ],
    "question": "A candle opens at 104, closes at 101 and ranges from 99 to 105. How tall is its body?",
    "answers": [
      "3 points",
      "6 points",
      "2 points"
    ],
    "correct": 0
  },
  {
    "id": "candle-wicks",
    "title": "Look Beyond the Body",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Compare a wick with the previous and following intervals.",
    "content": [
      "The upper wick runs from the higher of the open and close to the high. The lower wick runs from the low to the lower of the open and close. A long upper wick shows that the candle closed below its high, but it cannot establish that a reversal will follow.",
      "Compare a wick with the previous and following intervals."
    ],
    "question": "A candle opens at 98, closes at 101 and reaches a high of 106. How long is the upper wick?",
    "answers": [
      "8 points",
      "5 points",
      "3 points"
    ],
    "correct": 1
  },
  {
    "id": "gaps",
    "title": "When Prices Jump",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Mark a gap as an observation rather than a guaranteed target.",
    "content": [
      "A full upward gap occurs when a candle’s low is above the prior candle’s high. The reverse is a full downward gap. An opening price may differ from the previous close even when the two ranges overlap. A return to a gap is never assured.",
      "Mark a gap as an observation rather than a guaranteed target."
    ],
    "question": "The previous candle ranged from 97 to 100. Which next range leaves a full gap above it?",
    "answers": [
      "101 to 104",
      "100 to 103",
      "99 to 105"
    ],
    "correct": 0
  },
  {
    "id": "swing-points",
    "title": "Find Swing Highs and Lows",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Write a simple swing definition and apply it to several candles.",
    "content": [
      "A swing high or low is a local turning point. One rule requires a high above the highs of both adjacent candles. Under this rule you need the following candle to close before confirming the swing. Use the same rule throughout your comparison.",
      "Write a simple swing definition and apply it to several candles."
    ],
    "question": "A swing high must exceed the highs immediately before and after it. Which three highs qualify the middle one?",
    "answers": [
      "101, 103, 105",
      "105, 105, 103",
      "101, 105, 103"
    ],
    "correct": 2
  },
  {
    "id": "trend",
    "title": "Trends Need Context",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Label a sequence and state what new price behavior would challenge it.",
    "content": [
      "In an uptrend, successive swing highs and lows tend to rise. In a downtrend, both tend to fall. A range has repeated moves between similar areas. A short-term decline can still occur within a longer-term uptrend.",
      "Label a sequence and state what new price behavior would challenge it."
    ],
    "question": "Successive swing highs rise from 102 to 106 and lows rise from 96 to 99. What does that sequence suggest?",
    "answers": [
      "A downtrend",
      "A range with unchanged boundaries",
      "An uptrend"
    ],
    "correct": 2
  },
  {
    "id": "support",
    "title": "Support as an Area",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 2,
    "icon": "stats-chart-outline",
    "description": "Mark a zone using more than one exact price point.",
    "content": [
      "Support refers to an area where price previously encountered buying interest or slowed a decline. It is a historical observation, not an invisible floor. Different traders may draw the area differently, and price can pass through it. Explain the evidence for the zone and what would invalidate your idea.",
      "Mark a zone using more than one exact price point."
    ],
    "question": "A decline has stalled near $50 three times. What is a reasonable description?",
    "answers": [
      "A possible support zone near $50",
      "A resistance zone at the recent highs",
      "A minimum price the market must respect"
    ],
    "correct": 0
  },
  {
    "id": "resistance",
    "title": "Resistance as an Area",
    "category": "Technical analysis",
    "chapterId": "read-charts",
    "minutes": 1,
    "icon": "stats-chart-outline",
    "description": "Compare a resistance zone with the surrounding trend.",
    "content": [
      "Resistance describes an area where price previously encountered selling interest or slowed an advance. A prior response does not require the same response later. Treat the area as context for observing price rather than a certain turning point.",
      "Compare a resistance zone with the surrounding trend."
    ],
    "question": "Three rallies stalled between $82 and $83. Which observation fits the chart?",
    "answers": [
      "Past support at the lows of the rallies",
      "A fixed ceiling on the next rally",
      "Past resistance around $82 to $83"
    ],
    "correct": 2
  },
  {
    "id": "moving-averages",
    "title": "Smooth the Noise",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Compare a short and long window on the same historical series.",
    "content": [
      "A simple moving average adds the closes in its window and divides by the number of closes. With each new close, the oldest one drops out. A longer window usually gives a smoother line that responds more slowly to recent changes.",
      "Compare a short and long window on the same historical series."
    ],
    "question": "The last three closes are 99, 102 and 105. What is their three-period simple moving average?",
    "answers": [
      "102",
      "105",
      "101"
    ],
    "correct": 0
  },
  {
    "id": "sma-ema",
    "title": "SMA and EMA",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Describe the trade-off between responsiveness and noise.",
    "content": [
      "A simple moving average weights each price in its window equally. PipWise starts an exponential moving average (EMA) with a simple average. Each update moves the previous EMA toward the new close by a fraction of 2 ÷ (period + 1). Recent prices carry more weight.",
      "Describe the trade-off between responsiveness and noise."
    ],
    "question": "A three-period EMA gives half the weight to the new close. If the prior EMA was 100 and the close is 104, what is the updated EMA?",
    "answers": [
      "101",
      "104",
      "102"
    ],
    "correct": 2
  },
  {
    "id": "rsi",
    "title": "Read RSI Carefully",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Record the lookback and surrounding trend alongside an RSI observation.",
    "content": [
      "The Relative Strength Index (RSI) compares smoothed gains and losses from changes in closing prices. Divide the average gain by the sum of the average gain and the average loss magnitude, then multiply by 100. If both are zero, PipWise uses 50. A value above 70 can persist in a strong trend.",
      "Record the lookback and surrounding trend alongside an RSI observation."
    ],
    "question": "The smoothed average gain and average loss are both 2. What is the RSI?",
    "answers": [
      "100 points",
      "50 points",
      "0 points"
    ],
    "correct": 1
  },
  {
    "id": "macd",
    "title": "Momentum and MACD",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Compare a crossover in a trend with one in a range.",
    "content": [
      "For MACD (12, 26, 9), subtract the 26-period EMA of closes from the 12-period EMA. The signal line is a nine-period EMA of that difference. The histogram equals the MACD line minus the signal line. A crossover can reverse quickly when prices move sideways.",
      "Compare a crossover in a trend with one in a range."
    ],
    "question": "The 12-period EMA is 105 and the 26-period EMA is 102. The signal line is 2. What is the histogram value?",
    "answers": [
      "3 points",
      "1 point",
      "5 points"
    ],
    "correct": 1
  },
  {
    "id": "bollinger",
    "title": "Bollinger Bands",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Distinguish a volatility observation from a direction forecast.",
    "content": [
      "A common Bollinger Bands setup places the bands two standard deviations above and below a 20-period simple moving average. With fixed settings, the distance between the bands reflects recent price variation. The direction of the next move is still uncertain.",
      "Distinguish a volatility observation from a direction forecast."
    ],
    "question": "With the same settings, what does a smaller gap between Bollinger Bands indicate?",
    "answers": [
      "A higher average closing price",
      "Greater variation in recent prices",
      "Less variation in recent prices"
    ],
    "correct": 2
  },
  {
    "id": "atr",
    "title": "Measure Range with ATR",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Use a range measure to describe movement without choosing a direction.",
    "content": [
      "To find true range, compare the current high, current low and previous close. Subtract the smallest of the three prices from the largest to include any gap. After the initial average, a 14-period Average True Range (ATR) gives the latest range a weight of 1/14. ATR measures volatility without specifying direction.",
      "Use a range measure to describe movement without choosing a direction."
    ],
    "question": "The previous close was 100. Today’s high is 108 and low is 105. What is today’s true range?",
    "answers": [
      "8 points",
      "3 points",
      "5 points"
    ],
    "correct": 0
  },
  {
    "id": "volume",
    "title": "What Volume Can Tell You",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Check what your chart’s volume field actually measures.",
    "content": [
      "Volume measures activity according to the data source and instrument. Exchange trade volume and a forex platform’s tick count are different things. A rise in activity can add context to a price move, but it does not identify every participant’s intent or guarantee continuation.",
      "Check what your chart’s volume field actually measures."
    ],
    "question": "A forex feed reports 500 price ticks. What does that figure measure?",
    "answers": [
      "The number of recorded ticks",
      "The total currency units traded",
      "The number of distinct traders"
    ],
    "correct": 0
  },
  {
    "id": "trend-lines",
    "title": "Draw a Consistent Trend Line",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Apply one drawing rule to several historical sections.",
    "content": [
      "A trend line connects selected historical points to make a slope visible. Its placement depends on which points are chosen and whether bodies or wicks are used. Define a drawing rule before evaluating it and avoid moving the line only to preserve a preferred interpretation.",
      "Apply one drawing rule to several historical sections."
    ],
    "question": "Which approach makes a trend line easier to reproduce?",
    "answers": [
      "Choose new anchors after each losing trade",
      "Connect swing lows using one defined rule",
      "Alternate between bodies and wicks to fit the outcome"
    ],
    "correct": 1
  },
  {
    "id": "breakouts",
    "title": "Observe a Breakout",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 1,
    "icon": "construct-outline",
    "description": "Write a breakout rule without looking at the following candles.",
    "content": [
      "A breakout is a move beyond a defined area. A rule might require a completed candle to close above resistance. Under that rule a wick above resistance alone is insufficient. Specify the timeframe and level before checking the result.",
      "Write a breakout rule without looking at the following candles."
    ],
    "question": "Your rule calls for a five-minute close above 100. Which observation meets it?",
    "answers": [
      "A five-minute candle peaks at 100.10 and closes at 99.90",
      "A five-minute candle closes at 100.10",
      "A one-minute close reaches 100.10 early in the interval"
    ],
    "correct": 1
  },
  {
    "id": "false-breakouts",
    "title": "When a Break Does Not Hold",
    "category": "Technical analysis",
    "chapterId": "technical-tools",
    "minutes": 2,
    "icon": "construct-outline",
    "description": "Review one failed break using the rule you wrote before it.",
    "content": [
      "A move beyond a range can return inside it. Traders may call this a false breakout, but the label depends on an explicit time window and invalidation rule. Use the experience to examine the rule rather than assuming any tool can eliminate every unsuccessful observation.",
      "Review one failed break using the rule you wrote before it."
    ],
    "question": "A break fails if price closes back in the range within two bars. Which observation qualifies?",
    "answers": [
      "The third bar is the first to close inside",
      "The first two bars only wick inside",
      "The second bar closes back inside"
    ],
    "correct": 2
  },
  {
    "id": "risk",
    "title": "Protect Your Next Opportunity",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "Calculate a sample budget before considering a position size.",
    "content": [
      "A risk budget sets a planned loss in dollars. PipWise estimates risk by dividing the loss at the stop price, including both fees, by equity before the order. Multiply by 100 for a percentage. A 1% example is for practice. An actual exit can cost more.",
      "Calculate a sample budget before considering a position size."
    ],
    "question": "You have $10,000 in equity and $4,000 available. What is 1% of your equity?",
    "answers": [
      "$40",
      "$1,000",
      "$100"
    ],
    "correct": 2
  },
  {
    "id": "risk-budget",
    "title": "A Budget Is a Limit",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "Add the planned loss amounts across a sample set of positions.",
    "content": [
      "A risk budget should be chosen before an outcome is known. If a scenario could affect several positions at once, add up their planned losses. Treat that sum as an estimate. The actual loss can exceed it if the positions close at worse prices.",
      "Add the planned loss amounts across a sample set of positions."
    ],
    "question": "Three trades could lose $30, $20 and $40 in one scenario. What is the combined planned loss?",
    "answers": [
      "$40",
      "$90",
      "$30"
    ],
    "correct": 1
  },
  {
    "id": "position-size",
    "title": "Quantity Changes the Outcome",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "Compare two quantities using the same entry and hypothetical exit.",
    "content": [
      "For a long, subtract entry from exit and multiply by the quantity. For a short, subtract exit from entry before multiplying. That gives the profit or loss in the quote currency. Convert it to the account currency if needed. For the same move, doubling the units doubles the result before fees.",
      "Compare two quantities using the same entry and hypothetical exit."
    ],
    "question": "You buy 200 EUR/USD units at 1.10 and close at 1.12. What is the result before fees?",
    "answers": [
      "A $4 gain",
      "A $4 loss",
      "A $2 gain"
    ],
    "correct": 0
  },
  {
    "id": "stop-targets",
    "title": "Plan Protective Levels",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 2,
    "icon": "shield-checkmark-outline",
    "description": "State your intended exit rule in plain language.",
    "content": [
      "A buy stop goes below the entry and a profit target above it. Reverse these levels for a sell. They start as reminders. If you turn on automatic simulated exits, the first practice quote to reach or cross either level closes the trade at that quote. A gap can increase the loss.",
      "State your intended exit rule in plain language."
    ],
    "question": "A PipWise buy order enters at $80. Which pair gives a valid stop loss and take profit?",
    "answers": [
      "Stop at $79, target at $82",
      "Stop at $82, target at $79",
      "Stop at $80, target at $82"
    ],
    "correct": 0
  },
  {
    "id": "risk-reward",
    "title": "Compare Risk and Potential Reward",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "Calculate both distances and keep them separate from probability.",
    "content": [
      "Divide the potential gain by the size of the planned loss to find the reward-to-risk ratio. Use comparable dollar amounts after costs. The ratio says nothing about how often either outcome occurs. Even a relatively large possible reward can come with a low success rate.",
      "Calculate both distances and keep them separate from probability."
    ],
    "question": "One scenario gains $60 and the other loses $30 after costs. What is the reward-to-risk ratio?",
    "answers": [
      "1 to 2",
      "2 to 1",
      "3 to 1"
    ],
    "correct": 1
  },
  {
    "id": "correlation",
    "title": "Different Symbols, Shared Exposure",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "List the common drivers across your sample positions.",
    "content": [
      "Positions in different symbols can still react to similar forces. Several pairs involving the same currency may create overlapping exposure. Historical correlation can change, so a past relationship is context rather than a guarantee of diversification.",
      "List the common drivers across your sample positions."
    ],
    "question": "You buy both EUR/USD and GBP/USD. What do the positions share?",
    "answers": [
      "Both gain when USD strengthens against both base currencies",
      "Only the euro position is sensitive to USD",
      "Both can lose when USD strengthens against both base currencies"
    ],
    "correct": 2
  },
  {
    "id": "leverage",
    "title": "Understand Leverage",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "Explain why leverage changes capital sensitivity rather than prediction accuracy.",
    "content": [
      "Divide the full dollar value of a trade by the leverage factor to find the margin. For $2,000 of exposure, 1:1 reserves $2,000 and 1:10 reserves $200. For equal quantities and the same entry and exit prices, the fees and dollar result stay the same. A loss can exceed the margin.",
      "Explain why leverage changes capital sensitivity rather than prediction accuracy."
    ],
    "question": "A virtual order at 1:1 has a $2,000 entry value. How much does PipWise reserve before fees?",
    "answers": [
      "$2,000",
      "$200",
      "$20"
    ],
    "correct": 0
  },
  {
    "id": "margin",
    "title": "Margin Is Not the Same as Cost",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "Keep collateral, costs, and potential loss as separate concepts.",
    "content": [
      "Initial margin is the amount set aside for a trade. A fee is a separate cost. With leveraged positions, PipWise warns when equity falls to 100% of used margin. At 50% or below, the simulator closes the oldest leveraged trade first and checks the level again.",
      "Keep collateral, costs, and potential loss as separate concepts."
    ],
    "question": "What does initial margin represent in a leveraged account?",
    "answers": [
      "A commission on opening the position",
      "The largest possible loss on the position",
      "Collateral required to open the position"
    ],
    "correct": 2
  },
  {
    "id": "slippage",
    "title": "Expected and Actual Execution",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 2,
    "icon": "shield-checkmark-outline",
    "description": "Compare the price you saw during review with the recorded fill price.",
    "content": [
      "Slippage measures the difference between expected and actual execution prices. A higher price hurts a buyer and helps a seller, before costs. The demo quote can change during review. PipWise fills at the simulated quote on confirmation and omits order-book delays and partial fills. Legacy fixed positions keep their old marks and no live exchange receives the order.",
      "Compare the price you saw during review with the recorded fill price."
    ],
    "question": "A buyer expected $80 and paid $80.05. How did the execution price differ per unit?",
    "answers": [
      "$0.05 better for the buyer",
      "No difference until the position closes",
      "$0.05 worse for the buyer"
    ],
    "correct": 2
  },
  {
    "id": "drawdown",
    "title": "Track the Drop from a Peak",
    "category": "Risk management",
    "chapterId": "risk-management",
    "minutes": 1,
    "icon": "shield-checkmark-outline",
    "description": "Identify the time series used before comparing two drawdown statistics.",
    "content": [
      "Divide the decline from a previous peak by that peak to get the drawdown fraction. PipWise starts with the initial balance and adds each closed trade’s net result in order. Maximum closed drawdown is the largest percentage drop on that curve. It excludes price changes while positions are open.",
      "Identify the time series used before comparing two drawdown statistics."
    ],
    "question": "A closed-trade balance peaks at $12,000 and falls to $10,800. What is the drawdown?",
    "answers": [
      "12%",
      "10%",
      "11.1%"
    ],
    "correct": 1
  },
  {
    "id": "hypothesis",
    "title": "Write a Testable Idea",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Write a hypothesis that another learner could check.",
    "content": [
      "A testable trade idea states what you observe, what you expect under specified conditions, and what would contradict the idea. It should be possible to review the statement after the event. A vague belief that an asset is good or bad is harder to evaluate consistently.",
      "Write a hypothesis that another learner could check."
    ],
    "question": "Which hypothesis can someone else check with a chart?",
    "answers": [
      "The next hourly candle will close above 100",
      "Price should look stronger soon",
      "The market has room to improve"
    ],
    "correct": 0
  },
  {
    "id": "entry-conditions",
    "title": "Define an Entry Condition",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Write one observable condition without using the phrase looks good.",
    "content": [
      "An entry condition describes an observable event rather than an urge. It might refer to a price area or a completed interval under a practice rule. Define it before evaluating an example so that your decisions do not shift with the result.",
      "Write one observable condition without using the phrase looks good."
    ],
    "question": "Which entry condition could two learners check the same way?",
    "answers": [
      "The next candle looks convincing",
      "There seems to be enough upward momentum",
      "A completed 15-minute candle closes above 100"
    ],
    "correct": 2
  },
  {
    "id": "invalidation",
    "title": "Know What Would Change Your Mind",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Write a condition that would lead you to reject your own hypothesis.",
    "content": [
      "Invalidation describes evidence that conflicts with the original trade idea. It helps you distinguish a planned review from changing a rule to avoid acknowledging a mistake. State the relevant price behavior or condition, along with the timeframe on which you will evaluate it.",
      "Write a condition that would lead you to reject your own hypothesis."
    ],
    "question": "Your idea requires every hourly close to stay above 100. Which observation invalidates it?",
    "answers": [
      "An hourly close at 99.80",
      "An intrahour low of 99.80 and close of 101",
      "An hourly high above 102"
    ],
    "correct": 0
  },
  {
    "id": "exit-rules",
    "title": "Plan the Exit",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Write both favorable and unfavorable exit scenarios.",
    "content": [
      "An exit rule can specify a price, a time or a change in the reason for entering. You can close a practice position in Portfolio. If you want a price level to close it automatically, enable automatic simulated exits when opening the trade. A note about time remains a reminder.",
      "Write both favorable and unfavorable exit scenarios."
    ],
    "question": "Which exit rule can you check without first knowing the total profit?",
    "answers": [
      "Exit just before the day’s highest price",
      "Exit immediately before the trend reverses",
      "Exit after three complete hourly bars"
    ],
    "correct": 2
  },
  {
    "id": "sizing-plan",
    "title": "Turn a Plan into a Quantity",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Compare the order preview with your own quantity calculation.",
    "content": [
      "Free margin equals equity minus the margin already in use. A new order needs free margin for both the initial margin and the entry fee. In the calculator, try a stop distance and a loss budget. Check how rounding down to the next valid lot size affects the estimate.",
      "Compare the order preview with your own quantity calculation."
    ],
    "question": "A practice order reserves $2,000 and has an entry fee of $0.40. How much free margin must be available to open it?",
    "answers": [
      "$2,000.00",
      "$2,000.40",
      "$1,999.60"
    ],
    "correct": 1
  },
  {
    "id": "economic-calendar",
    "title": "Use an Economic Calendar",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Separate the event time, expected value, actual release, and price response.",
    "content": [
      "An economic calendar lists scheduled releases such as policy decisions and economic reports. A schedule alone cannot tell you the result or the market’s response. Verify dates, time zones and revisions using a current source. PipWise does not provide a live calendar.",
      "Separate the event time, expected value, actual release, and price response."
    ],
    "question": "What can an economic calendar identify before a release?",
    "answers": [
      "The size of the market reaction",
      "The scheduled publication time",
      "The final revised data value"
    ],
    "correct": 1
  },
  {
    "id": "premarket-check",
    "title": "Make a Before-Trade Check",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Use the same short checklist for three practice decisions.",
    "content": [
      "A short checklist can help you spot omissions. Include the symbol, timeframe, age of the prices, entry idea, exit conditions, quantity and costs. Compare the checklist to your journal after each practice order.",
      "Use the same short checklist for three practice decisions."
    ],
    "question": "A trade journal repeatedly omits fees. Which addition to a checklist addresses that omission?",
    "answers": [
      "Count how many trades closed profitably",
      "Add the most recent price target",
      "Record the estimated costs before entry"
    ],
    "correct": 2
  },
  {
    "id": "no-trade",
    "title": "Choosing to Wait",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 2,
    "icon": "clipboard-outline",
    "description": "Record one reasoned no-trade observation in your journal.",
    "content": [
      "Not taking a trade is also a decision. If your entry conditions are absent, the data is unclear, or the quantity does not fit the account, waiting can preserve the integrity of the practice plan. Activity by itself is not evidence of learning or a reason to change the rule.",
      "Record one reasoned no-trade observation in your journal."
    ],
    "question": "Your rule requires a close above 100. Price touches 101 but closes at 99. Which choice follows the rule?",
    "answers": [
      "Wait for a qualifying close",
      "Enter because the high exceeded 100",
      "Lower the threshold to 98 after the close"
    ],
    "correct": 0
  },
  {
    "id": "trade-journal",
    "title": "Record the Reason, Not Just the Result",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Write your reasoning before pressing the practice order button.",
    "content": [
      "Record the observed context, hypothesis, quantity and intended exit before entering. When the trade closes, add the actual price, fees and process notes. Comparing the two entries can reveal where hindsight changed your interpretation.",
      "Write your reasoning before pressing the practice order button."
    ],
    "question": "Which note captures reasoning before a practice order?",
    "answers": [
      "I plan to exit if the next hourly close is below 100",
      "The order closed at 100 with a small loss",
      "With hindsight, I should have exited earlier"
    ],
    "correct": 0
  },
  {
    "id": "review-checklist",
    "title": "A Repeatable Review",
    "category": "Process",
    "chapterId": "trade-plans",
    "minutes": 1,
    "icon": "clipboard-outline",
    "description": "Review one winning and one losing example with the same questions.",
    "content": [
      "Use consistent review questions after both gains and losses. Ask whether the entry condition occurred, the quantity matched the plan, the exit rule was followed, and costs were included. A positive outcome can occur after a poor process, so review behavior separately from profit.",
      "Review one winning and one losing example with the same questions."
    ],
    "question": "A trade made money despite breaking the entry rule. How should it be recorded?",
    "answers": [
      "Profitable trade, entry rule followed",
      "Profitable trade, entry rule missed",
      "Loss, because the process was flawed"
    ],
    "correct": 1
  },
  {
    "id": "mindset",
    "title": "Trade the Plan, Not the Feeling",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 1,
    "icon": "heart-outline",
    "description": "Write a plan that remains understandable after your mood changes.",
    "content": [
      "A trading plan records the hypothesis, entry conditions, risk, and exit before a position is opened. Strong emotions can tempt you to change those rules after the result begins to unfold. A written record makes the change visible and easier to review.",
      "Write a plan that remains understandable after your mood changes."
    ],
    "question": "When is a written exit rule most useful for comparing later decisions with the plan?",
    "answers": [
      "After the position has closed",
      "Once the trade shows a loss",
      "Before the position opens"
    ],
    "correct": 2
  },
  {
    "id": "overconfidence",
    "title": "A Winning Streak Is a Small Sample",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 1,
    "icon": "heart-outline",
    "description": "Review the sample size before changing a practice rule.",
    "content": [
      "Several successful decisions can increase confidence faster than the evidence justifies. A short streak does not establish that a process works across different conditions. Keep position rules consistent while collecting a broader record rather than treating recent wins as certainty.",
      "Review the sample size before changing a practice rule."
    ],
    "question": "Three practice trades won in one rising market. Which question remains open?",
    "answers": [
      "Whether the three recorded trades won",
      "How the rule works in a declining market",
      "Whether the sample contains three trades"
    ],
    "correct": 1
  },
  {
    "id": "loss-aversion",
    "title": "Notice the Discomfort of a Loss",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 1,
    "icon": "heart-outline",
    "description": "Name the feeling, then review the rule separately.",
    "content": [
      "The discomfort of realizing a loss can encourage delaying an exit or changing a plan. Acknowledging that feeling is different from proving the trade idea remains valid. Compare current evidence with the written rule rather than with the desire to avoid a negative result.",
      "Name the feeling, then review the rule separately."
    ],
    "question": "A planned exit condition occurs, but closing would realize a loss. What should you compare with your written rule?",
    "answers": [
      "The observed market conditions",
      "The desire to finish the day ahead",
      "The gain needed to recover the last loss"
    ],
    "correct": 0
  },
  {
    "id": "revenge-trading",
    "title": "Pause After a Setback",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 2,
    "icon": "heart-outline",
    "description": "Write the next idea without referring to the amount of the previous loss.",
    "content": [
      "Revenge trading describes making a new decision mainly to recover a prior loss. A larger or rushed position can introduce a new risk without improving the original reasoning. A pause and written review can help you separate the next idea from the emotional impact of the last one.",
      "Write the next idea without referring to the amount of the previous loss."
    ],
    "question": "Which decision best illustrates revenge trading?",
    "answers": [
      "Pause after a loss to check the journal",
      "Follow the next independent setup at planned size",
      "Double the next order just to recoup a loss"
    ],
    "correct": 2
  },
  {
    "id": "fomo",
    "title": "The Fear of Missing Out",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 2,
    "icon": "heart-outline",
    "description": "Describe the entry condition separately from the feeling of urgency.",
    "content": [
      "A fast move can create pressure to join immediately, even when your entry rule is absent. That feeling does not supply evidence about the next price. Compare the opportunity with your documented conditions, and recognize that a market will continue to offer observations even after one move has passed.",
      "Describe the entry condition separately from the feeling of urgency."
    ],
    "question": "Price jumps before your entry condition occurs. What suggests fear of missing out?",
    "answers": [
      "Entering because this feels like the last chance",
      "Checking whether the next close meets the rule",
      "Writing down the move without entering"
    ],
    "correct": 0
  },
  {
    "id": "confirmation-bias",
    "title": "Look for Conflicting Evidence",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 1,
    "icon": "heart-outline",
    "description": "Find one piece of counterevidence for your current chart interpretation.",
    "content": [
      "Confirmation bias is a tendency to favor information that supports an existing belief. In a chart review, you might notice supporting candles while ignoring nearby contradictions. Deliberately record one observation that challenges your interpretation before deciding how strong the evidence is.",
      "Find one piece of counterevidence for your current chart interpretation."
    ],
    "question": "You expect a rise. Which habit helps you test that belief?",
    "answers": [
      "Keep only charts with rising closes",
      "Skip the trades that contradicted the idea",
      "Record evidence for a possible decline"
    ],
    "correct": 2
  },
  {
    "id": "patience",
    "title": "Practice Waiting Consistently",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 1,
    "icon": "heart-outline",
    "description": "Review a session in which no entry condition occurred.",
    "content": [
      "Patience in a practice plan means waiting for defined conditions rather than simply waiting a fixed number of minutes. It can be evaluated by comparing actions with the rule. A quiet session may contain fewer valid observations, and that does not make the learning session unsuccessful.",
      "Review a session in which no entry condition occurred."
    ],
    "question": "A session ends with no valid entry. Which measure best captures patience?",
    "answers": [
      "How long the trading app was open",
      "Whether you waited for the entry condition",
      "How many trades you reviewed"
    ],
    "correct": 1
  },
  {
    "id": "routines",
    "title": "Build a Small Routine",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 1,
    "icon": "heart-outline",
    "description": "Choose a routine you can repeat for one week of practice.",
    "content": [
      "A repeatable routine reduces the number of steps you must remember during a decision. For practice, a routine might include checking the data source, describing the chart, writing a scenario, and reviewing later. Keep it short enough to perform consistently and revise it deliberately after review.",
      "Choose a routine you can repeat for one week of practice."
    ],
    "question": "Which routine helps compare practice decisions over time?",
    "answers": [
      "Change the checks based on the last result",
      "Use the same short checklist and review the notes",
      "Record the steps only for profitable trades"
    ],
    "correct": 1
  },
  {
    "id": "fatigue",
    "title": "Notice Attention and Fatigue",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 2,
    "icon": "heart-outline",
    "description": "Note one environmental condition before starting a learning session.",
    "content": [
      "Attention can vary with sleep, distractions, and the length of a session. A practice mistake may come from missing information rather than from a market concept. Record those conditions alongside your decisions so that you can distinguish execution habits from the rule being studied.",
      "Note one environmental condition before starting a learning session."
    ],
    "question": "You missed a step in three late sessions. What could help test whether attention played a role?",
    "answers": [
      "Log session length, distractions and skipped steps",
      "Calculate the average profit from those trades",
      "Compare the price range for the three sessions"
    ],
    "correct": 0
  },
  {
    "id": "uncertainty",
    "title": "Leave Room for Not Knowing",
    "category": "Psychology",
    "chapterId": "psychology",
    "minutes": 1,
    "icon": "heart-outline",
    "description": "Write a complete observation that includes what remains unknown.",
    "content": [
      "A useful market explanation can include uncertainty. A blurred chart, missing timeframe, or conflicting observations may justify an unclear conclusion. Forcing a direction when the available information is insufficient makes the result sound more certain without improving the evidence.",
      "Write a complete observation that includes what remains unknown."
    ],
    "question": "A screenshot omits the symbol and timeframe. How should you report its trend?",
    "answers": [
      "Assume it shows daily candles for the last asset viewed",
      "Describe the visible move and note the missing context",
      "Infer the timeframe from the candle colors"
    ],
    "correct": 1
  },
  {
    "id": "virtual-orders",
    "title": "Place a Virtual Order",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Use the order preview to explain the asset, direction, and quantity.",
    "content": [
      "A practice order records the asset, direction, lot size, units, leverage, margin and entry price. The demo quote can move while you review the order. PipWise uses the current simulated quote at confirmation and virtual funds. No order goes to a broker or exchange. Legacy fixed positions keep their existing marks.",
      "Use the order preview to explain the asset, direction, and quantity."
    ],
    "question": "Which price sets the entry for a new practice order?",
    "answers": [
      "The price when you first opened the form",
      "The latest quote from an external market chart",
      "The simulated quote when you confirm"
    ],
    "correct": 2
  },
  {
    "id": "order-fees",
    "title": "Account for Both Fees",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 2,
    "icon": "flask-outline",
    "description": "Compare a flat price result before and after simulated fees.",
    "content": [
      "PipWise charges 0.02% of the dollar entry value when a trade opens and 0.02% of the dollar exit value when it closes. Each $1,000 of value costs $0.20 per side. Trade history subtracts both fees from the price result. The wallet has already paid the entry fee, so only the exit fee is charged at closure.",
      "Compare a flat price result before and after simulated fees."
    ],
    "question": "A position worth $1,000 at entry closes at the same price. What is the net result after both fees?",
    "answers": [
      "A $0.20 loss",
      "A $0.40 loss",
      "A $0.00 result"
    ],
    "correct": 1
  },
  {
    "id": "reserved-capital",
    "title": "Cash and Reserved Capital",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Reconcile available cash and reserved capital after a sample order.",
    "content": [
      "PipWise subtracts the initial margin and entry fee from cash. The margin still counts toward equity. At the close, PipWise releases that original margin, adds the signed price result and deducts the exit fee. Free margin can differ from cash because open gains and losses affect equity.",
      "Reconcile available cash and reserved capital after a sample order."
    ],
    "question": "You start with $10,000, reserve $1,000 and pay $0.20 to open. What cash remains available?",
    "answers": [
      "$8,999.80",
      "$9,000.00",
      "$9,999.80"
    ],
    "correct": 0
  },
  {
    "id": "mark-price",
    "title": "Understand the Mark",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 2,
    "icon": "flask-outline",
    "description": "Check whether a quote is live, delayed, historical, or simulated.",
    "content": [
      "A mark is the price used to value an open position. New positions use the same moving simulated quote as the Trade chart. Positions labeled Legacy fixed keep their original pricing model. External market charts and chart quizzes do not set practice prices. The mark is synthetic and does not come from a live exchange.",
      "Check whether a quote is live, delayed, historical, or simulated."
    ],
    "question": "Which price marks a new open position in Portfolio?",
    "answers": [
      "The latest close in an unrelated chart exercise",
      "The current moving demo quote for its symbol",
      "The quote frozen when you first opened the form"
    ],
    "correct": 1
  },
  {
    "id": "realized-pnl",
    "title": "When a Result Becomes Realized",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Compare closed results with the original hypothesis in your journal.",
    "content": [
      "When a position closes, PipWise records its realized profit or loss in trade history. Start with the price gain or loss in dollars and subtract the entry and exit fees once each. Returning reserved capital to cash does not count as profit.",
      "Compare closed results with the original hypothesis in your journal."
    ],
    "question": "A trade earns $50 before fees. Entry costs $0.40 and exit costs $0.41. What realized gain appears after fees?",
    "answers": [
      "$49.19",
      "$49.59",
      "$50.00"
    ],
    "correct": 0
  },
  {
    "id": "unrealized-pnl",
    "title": "Read Open Profit and Loss",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Read the fee label before comparing open and closed results.",
    "content": [
      "Open profit or loss (P&L) compares the current mark with the entry before fees. Add this signed value to available cash and reserved capital to find current equity. Cash already reflects entry fees. The exit fee applies when you close.",
      "Read the fee label before comparing open and closed results."
    ],
    "question": "Cash after entry fees is $8,999.80, reserved capital is $1,000 and open P&L is +$5. What is equity?",
    "answers": [
      "$10,004.60",
      "$10,004.80",
      "$9,004.80"
    ],
    "correct": 1
  },
  {
    "id": "closing-shorts",
    "title": "Close a Short Position",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Calculate one favorable and one unfavorable hypothetical short exit.",
    "content": [
      "For a short, subtract exit from entry and multiply by units. A lower exit yields a gain before fees. USD/JPY gives a result in yen. At closure, PipWise divides that yen result by the exit rate in yen per dollar to find the dollar result.",
      "Calculate one favorable and one unfavorable hypothetical short exit."
    ],
    "question": "You short 1,500 units of USD/JPY at 151 and exit at 150. What is the dollar result before fees?",
    "answers": [
      "A $10 loss",
      "A $1,500 gain",
      "A $10 gain"
    ],
    "correct": 2
  },
  {
    "id": "manual-targets",
    "title": "Targets Need Manual Review",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Compare the intended target with the actual recorded close.",
    "content": [
      "Stop-loss and take-profit levels start as reminders. To make a manual exit, choose Close position in Portfolio and confirm. The simulated price can move past your intended level. If you enabled automatic simulated exits, check history for the actual fill and reason.",
      "Compare the intended target with the actual recorded close."
    ],
    "question": "Your 1:1 practice trade has a take-profit reminder only. The quote passes it. What happens until you close?",
    "answers": [
      "The simulator closes at the recorded target",
      "The target locks in the gain without closing",
      "The position stays open and its value can change"
    ],
    "correct": 2
  },
  {
    "id": "journal-review",
    "title": "Review One Closed Trade",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Write one process lesson from a closed virtual trade.",
    "content": [
      "A closed-trade review can compare the initial reason, position size, fee-adjusted result, and adherence to the exit plan. Ask which parts of the process were observable at the time and which were learned later. Keep a distinction between a favorable result and a well-followed rule.",
      "Write one process lesson from a closed virtual trade."
    ],
    "question": "Which comparison helps separate decision quality from profit?",
    "answers": [
      "Planned exit rule versus action taken",
      "Highest price versus lowest price that day",
      "Largest gain versus largest loss so far"
    ],
    "correct": 0
  },
  {
    "id": "series-review",
    "title": "Look Across a Series",
    "category": "Practice lab",
    "chapterId": "practice-lab",
    "minutes": 1,
    "icon": "flask-outline",
    "description": "Identify one repeated process habit across several journal entries.",
    "content": [
      "Reviewing several decisions can reveal repeated habits that one trade cannot. Compare consistent rules across the series and include losing as well as winning examples. A series is still limited by its size and conditions, so record the range of situations it actually covers.",
      "Identify one repeated process habit across several journal entries."
    ],
    "question": "Which sample gives the fairest review of a rule over a week?",
    "answers": [
      "The best result from each trading day",
      "Only the setups that worked as expected",
      "Every logged decision using the rule that week"
    ],
    "correct": 2
  },
  {
    "id": "win-rate",
    "title": "A Win Rate Needs Context",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 1,
    "icon": "trophy-outline",
    "description": "Pair the win rate with average win and average loss.",
    "content": [
      "Divide the number of trades with a positive net result by the total number of closed trades. PipWise counts breakeven trades in the total. Win rate alone leaves out the size of each win and loss, so it cannot tell you total profit.",
      "Pair the win rate with average win and average loss."
    ],
    "question": "Two trades win, one loses and one breaks even after fees. What is the win rate?",
    "answers": [
      "66.7%",
      "75%",
      "50%"
    ],
    "correct": 2
  },
  {
    "id": "average-payoff",
    "title": "Compare Average Win and Loss",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 1,
    "icon": "trophy-outline",
    "description": "Compare an average result with the best and worst closed trades.",
    "content": [
      "To find the average win, add the positive results and divide by the number of wins. Calculate the average loss using only the negative results. A single large result can move an average considerably, so check the individual outcomes too.",
      "Compare an average result with the best and worst closed trades."
    ],
    "question": "Closed results are +$30, +$10 and −$25. What is the average win?",
    "answers": [
      "$15",
      "$20",
      "$5.00"
    ],
    "correct": 1
  },
  {
    "id": "profit-factor",
    "title": "Read Profit Factor",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 1,
    "icon": "trophy-outline",
    "description": "Check both components before interpreting the ratio.",
    "content": [
      "Divide the sum of positive net trade results by the absolute value of the sum of negative ones. When there are no losses, the denominator is zero, profit factor is undefined, and PipWise shows a dash. Profit factor describes the recorded sample and cannot predict the next result.",
      "Check both components before interpreting the ratio."
    ],
    "question": "Winning trades total $120 and losing trades total −$60 after fees. What is the profit factor?",
    "answers": [
      "0.5",
      "2.0",
      "1.5"
    ],
    "correct": 1
  },
  {
    "id": "expectancy",
    "title": "Average Result per Trade",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 1,
    "icon": "trophy-outline",
    "description": "Record the sample and sizing assumptions beside an average.",
    "content": [
      "An average net result per trade divides total net closed results by the number of closed trades. It summarizes that observed series, including its costs and sizing choices. Changing the sample or quantity rules changes the meaning of the average.",
      "Record the sample and sizing assumptions beside an average."
    ],
    "question": "Three closed trades end at +$12, −$3 and $0 after fees. What is the average net result per trade?",
    "answers": [
      "$3.00",
      "$4.50",
      "$9.00"
    ],
    "correct": 0
  },
  {
    "id": "sample-size",
    "title": "Give the Sample Room to Grow",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 1,
    "icon": "trophy-outline",
    "description": "Describe what your sample includes and what it leaves out.",
    "content": [
      "A small set of outcomes can change sharply after one additional result. Larger samples can provide more information, but a large sample from only one type of condition may still be narrow. Describe both the number of observations and the conditions represented before drawing a conclusion.",
      "Describe what your sample includes and what it leaves out."
    ],
    "question": "You tested a rule on 1,000 rising-market examples. What limitation remains?",
    "answers": [
      "The sample omits falling markets",
      "The sample has no measured size",
      "A single example determines the whole result"
    ],
    "correct": 0
  },
  {
    "id": "backtesting",
    "title": "Keep the Future Hidden",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 1,
    "icon": "trophy-outline",
    "description": "Hide later candles when evaluating an earlier entry condition.",
    "content": [
      "A historical test evaluates a specified rule on past observations. Looking at later prices while defining earlier decisions introduces hindsight. Record assumptions about execution, costs, and which information was available at each point, and avoid repeatedly changing the rule to fit the same sample.",
      "Hide later candles when evaluating an earlier entry condition."
    ],
    "question": "A decision is made at noon. Which input introduces future information?",
    "answers": [
      "The previous session’s closing price",
      "That day’s 4 p.m. closing price",
      "A completed candle ending at 11 a.m."
    ],
    "correct": 1
  },
  {
    "id": "forward-testing",
    "title": "Practice a Rule as Events Unfold",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 2,
    "icon": "trophy-outline",
    "description": "Write each decision before viewing its later result.",
    "content": [
      "In forward practice, write the rule first and apply it as observations arrive. Record each decision before seeing the outcome. This can reveal unclear conditions. The moving demo uses simulated prices, so these results cannot establish performance in a live market. Legacy fixed positions keep their original marks and neither model reports live exchange fills.",
      "Write each decision before viewing its later result."
    ],
    "question": "Which action tests a rule as events unfold?",
    "answers": [
      "Adjust the rule after viewing the following candle",
      "Select successful setups from last week’s charts",
      "Record a decision before the next candle appears"
    ],
    "correct": 2
  },
  {
    "id": "review-plan",
    "title": "Choose Your Next Learning Goal",
    "category": "Performance",
    "chapterId": "review-grow",
    "minutes": 2,
    "icon": "trophy-outline",
    "description": "Choose one small improvement and a date to review your practice.",
    "content": [
      "A useful review ends with a specific next learning goal. Choose one behavior or concept that your record shows needs work, define how you will practice it, and decide when you will review again. Completing this course is a foundation for continued observation, not proof that trading outcomes are predictable.",
      "Choose one small improvement and a date to review your practice."
    ],
    "question": "Which goal has a measurable action and a review time?",
    "answers": [
      "Log fees on five practice trades and check them on Friday",
      "Pay closer attention to fees next time",
      "Improve my future results as soon as possible"
    ],
    "correct": 0
  }
];

export const lessonChapters: LessonChapter[] = [
  {
    "id": "why-trade",
    "title": "Why Trade",
    "category": "Foundations",
    "color": "#FEF5DA",
    "icon": "flag-outline",
    "lessonIds": [
      "why-people-trade",
      "realistic-expectations",
      "practice-first",
      "participants",
      "forex"
    ]
  },
  {
    "id": "market-basics",
    "title": "Meet the Markets",
    "category": "Foundations",
    "color": "#EAF3FF",
    "icon": "globe-outline",
    "lessonIds": [
      "base-quote",
      "bid-ask",
      "spreads",
      "pips",
      "long-short",
      "notional",
      "contract-size",
      "liquidity",
      "volatility",
      "market-hours"
    ]
  },
  {
    "id": "read-charts",
    "title": "Read the Chart",
    "category": "Technical analysis",
    "color": "#F1EDFF",
    "icon": "stats-chart-outline",
    "lessonIds": [
      "candles",
      "timeframes",
      "chart-types",
      "candle-body",
      "candle-wicks",
      "gaps",
      "swing-points",
      "trend",
      "support",
      "resistance"
    ]
  },
  {
    "id": "technical-tools",
    "title": "Your Chart Toolkit",
    "category": "Technical analysis",
    "color": "#E6F7F2",
    "icon": "construct-outline",
    "lessonIds": [
      "moving-averages",
      "sma-ema",
      "rsi",
      "macd",
      "bollinger",
      "atr",
      "volume",
      "trend-lines",
      "breakouts",
      "false-breakouts"
    ]
  },
  {
    "id": "risk-management",
    "title": "Protect Your Practice",
    "category": "Risk management",
    "color": "#FFF0EE",
    "icon": "shield-checkmark-outline",
    "lessonIds": [
      "risk",
      "risk-budget",
      "position-size",
      "stop-targets",
      "risk-reward",
      "correlation",
      "leverage",
      "margin",
      "slippage",
      "drawdown"
    ]
  },
  {
    "id": "trade-plans",
    "title": "Build a Trading Plan",
    "category": "Process",
    "color": "#EAF3FF",
    "icon": "clipboard-outline",
    "lessonIds": [
      "hypothesis",
      "entry-conditions",
      "invalidation",
      "exit-rules",
      "sizing-plan",
      "economic-calendar",
      "premarket-check",
      "no-trade",
      "trade-journal",
      "review-checklist"
    ]
  },
  {
    "id": "psychology",
    "title": "Train Your Mindset",
    "category": "Psychology",
    "color": "#F1EDFF",
    "icon": "heart-outline",
    "lessonIds": [
      "mindset",
      "overconfidence",
      "loss-aversion",
      "revenge-trading",
      "fomo",
      "confirmation-bias",
      "patience",
      "routines",
      "fatigue",
      "uncertainty"
    ]
  },
  {
    "id": "practice-lab",
    "title": "Inside Your Practice Account",
    "category": "Practice lab",
    "color": "#E6F7F2",
    "icon": "flask-outline",
    "lessonIds": [
      "virtual-orders",
      "order-fees",
      "reserved-capital",
      "mark-price",
      "realized-pnl",
      "unrealized-pnl",
      "closing-shorts",
      "manual-targets",
      "journal-review",
      "series-review"
    ]
  },
  {
    "id": "review-grow",
    "title": "Measure and Keep Growing",
    "category": "Performance",
    "color": "#FEF5DA",
    "icon": "trophy-outline",
    "lessonIds": [
      "win-rate",
      "average-payoff",
      "profit-factor",
      "expectancy",
      "sample-size",
      "backtesting",
      "forward-testing",
      "review-plan"
    ]
  }
];
