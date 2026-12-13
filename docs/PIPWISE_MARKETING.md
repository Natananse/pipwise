# PipWise recording guide

Use the public puzzle in each heading. Keep **PipWise · Simulated exercise** visible, use the displayed choices in order and crop out any personal information. Record only the puzzle area. The captions below are drafts for educational clips.

## 1. Two pips, then five · PW21 and PW51

Show PW21 for 8 seconds. Reveal the gross move and both fees for 6 seconds. Switch to PW51 for the final 6 seconds and leave that answer hidden. End with “What’s your answer — A, B or C?”

**English**

EUR/USD rose two pips in this simulation. Did I make a profit after both fees? What if it rose five pips?

**አማርኛ**

በዚህ የልምምድ ግብይት የEUR/USD ዋጋ በ2 ፒፕ ጨመረ። ሁለቱንም ክፍያዎች ቀንሼ አተረፍኩ? በ5 ፒፕ ቢጨምርስ?

## 2. Where did the cash go? · CA11

Show the available cash moving from $10,000 to $8,915 and then $8,914.783 while the price stays at 1.08500. Keep the units and 0.02% entry fee visible.

**English**

I started with $10,000 in practice money. Where did the $1,085 go when I bought 1,000 euros?

**አማርኛ**

በልምምድ ሂሳቤ ውስጥ 10,000 ዶላር ነበረኝ። 1,000 ዩሮ ስገዛ 1,085 ዶላሩ የት ሄደ?

## 3. Eight wins out of ten · WR81

Show all ten net results on the chart. Pause after the two losses so viewers can add the amounts.

**English**

Eight $1 wins and two $5 losses in ten simulated trades. Did I finish ahead?

**አማርኛ**

ከ10 የልምምድ ግብይቶች በ8ቱ አንድ አንድ ዶላር አተረፍኩ። በ2ቱ ደግሞ አምስት አምስት ዶላር አጣሁ። በድምሩ አተረፍኩ?

## 4. A candle still forming · WT11

Keep the last close of 101 separate from the unfinished reading of 103. Show the choices Up, Down and Wait.

**English**

Simulation rule — choose Up if a candle closes above 102 or Down if it closes below 98. The candle is still forming at 103. What would you choose?

**አማርኛ**

በዚህ ልምምድ ካንድሉ ከ102 በላይ ከተዘጋ “ወደ ላይ”፣ ከ98 በታች ከተዘጋ “ወደ ታች” ይምረጡ። አሁን 103 ላይ ነው፣ ገና አልተዘጋም። ምን ይመርጣሉ?

## 5. Did I pass? · VF11

Keep **Virtual challenge • No real funding** on screen. Show the daily floor rule and the path from $10,000 through $9,650 to $9,500. Label the later $9,950 and $10,800 points **Hypothetical** throughout.

**English**

A virtual challenge with no real funding. Equity touched the $9,500 daily floor. If it later reached $10,800, would I pass?

**አማርኛ**

ይህ የልምምድ ፈተና ነው። እውነተኛ ገንዘብ አይሰጥም። የሂሳቤ ዋጋ ወደ ቀኑ ዝቅተኛ ገደብ 9,500 ዶላር ወረደ። በኋላ ወደ 10,800 ዶላር ቢያድግ ፈተናውን አልፋለሁ?

---

## Private creator key

Keep this section out of the recording, caption and public card. Letters follow the public version 1 choice order in `src/lib/puzzles.ts` and `src/lib/dailyPuzzles.ts`. Check the displayed choice labels before recording.

| Code | Choice | Explanation |
| --- | --- | --- |
| PW21 | C · −$0.23 | The 1,000-unit buy from 1.08500 to 1.08520 earns $0.20 gross, then $0.217 to open and $0.21704 to close leave −$0.23404. |
| PW51 | B · +$0.07 | At 1.08550 the $0.50 move less $0.217 and $0.21710 leaves +$0.06590 before rounding. |
| CA11 | B · Held as collateral | Cash falls from $10,000 to $8,914.783 because $1,085 is reserved and $0.217 is paid, leaving equity of $9,999.783 at the unchanged mark. |
| WR81 | C · No, −$2 | Eight net gains of $1 total $8 while two net losses of $5 total $10, leaving a $2 loss. |
| WT11 | C · Wait | The last closed candle at 101 met neither threshold and the unfinished 103 cannot satisfy a closing rule. |
| VF11 | A · Failed at $9,500 | Touching the daily floor ended the run, so the hypothetical rebound cannot erase the breach. |
