# PipWise practice wallet

PipWise uses simulated quotes and virtual USD. The definitions below apply to PipWise exercises only. They make no prediction about a broker’s leverage, margin, execution or fees.

## Contract sizes

The [version 1 contract table](../src/lib/contracts.ts) controls the lot grid, quantity conversion and available leverage. The forex examples use the [standard and micro lot sizes described by OANDA](https://help.oanda.com/us/en/faqs/micro-lots.htm). The four other contracts and all leverage limits are PipWise design choices.

| Market | Quantity per lot | Minimum and step in lots | Maximum leverage |
| --- | ---: | ---: | ---: |
| EUR/USD | 100,000 EUR | 0.01 | 1:30 |
| GBP/USD | 100,000 GBP | 0.01 | 1:30 |
| USD/JPY | 100,000 USD | 0.01 | 1:30 |
| BTC/USD | 1 BTC | 0.01 | 1:2 |
| XAU/USD | 100 troy ounces | 0.01 | 1:20 |
| WTI/USD | 100 barrels | 0.01 | 1:10 |
| SPX/USD | 1 USD per index point | 0.10 | 1:5 |

The order ticket starts at the minimum and 1:1. It offers 1:1, 1:2, 1:5, 1:10, 1:20 and 1:30 up to the market’s limit. A lot of SPX/USD gains or loses one dollar per one-point movement before fees. The quantity already includes the contract multiplier, so the simulator applies it once.

## How the USD wallet works

- For USD/JPY, USD exposure equals quantity. For all six USD-quoted markets it equals quantity multiplied by price.
- A fill reserves the entry exposure divided by the leverage factor. The entry fee is 0.02% of the full entry exposure. Cash falls by the margin plus the fee.
- A buy’s gross result is the change from entry to mark multiplied by quantity. Reverse the sign for a sell. Divide a USD/JPY result in yen by the current mark or the actual exit price to convert it to dollars.
- Used margin is the sum of the amounts reserved at entry. Balance equals cash plus used margin. Equity adds the gross result of all open positions to balance. Free margin equals equity minus used margin.
- The current marks must cover every moving position. A missing mark makes equity and free margin unknown and blocks new practice orders. The order ticket rechecks prices, levels, fees and funds on confirmation. Positive open gains can support margin beyond unreserved cash. Cash can therefore become negative while free margin is positive.
- A close returns the original entry margin, adds the gross result and deducts 0.02% of full exit exposure. The net result in history deducts both fees. Changing leverage alone affects the margin and can affect a stop-out. For the same quantity, entry and exit, it leaves fees and profit or loss unchanged.

The simulator retains full numeric precision. Displayed currency values may be rounded. When starting from a fresh account, balance reconciles to $10,000 plus all closed net results minus fees already charged on positions still open.

### Worked trade

Buy 0.10 lot of EUR/USD at 1.10000 and close at 1.10100 with no other positions. The [regression fixture](../tests/leveraged-practice.test.cjs) checks both leverage settings.

| Amount in virtual USD | 1:10 | 1:20 |
| --- | ---: | ---: |
| Entry exposure for 10,000 EUR | 11,000 | 11,000 |
| Entry margin | 1,100 | 550 |
| Entry fee | 2.20 | 2.20 |
| Equity on entry | 9,997.80 | 9,997.80 |
| Free margin on entry | 8,897.80 | 9,447.80 |
| Gross result | 10 | 10 |
| Exit fee on 11,010 | 2.202 | 2.202 |
| Net result | 5.598 | 5.598 |
| Displayed final balance | 10,005.60 | 10,005.60 |

## Simulated exits

The clock advances in one-second steps in the foreground while unpaused and a screen needs prices. Examples include Trade, Portfolio with positions or history visible, Profile showing open results, the tutorial and the virtual challenge. An active virtual challenge with open positions may also keep prices advancing across tabs. Suspension, pauses and relaunches do not generate catch-up ticks.

1. Stops and targets start as reminders. A new practice ticket can opt into automatic simulated exits with a stop, target or both. For a buy, the stop triggers at or below the stop price and the target at or above its level. For a sell, these comparisons reverse. The entire position closes at the first valid triggering quote, including any gap beyond the level. Missing quotes for one symbol do not prevent another symbol’s opted-in exit.
2. After those exits, the simulator calculates margin level as 100 × equity ÷ total used margin across the account. A warning appears at or below 100% when a leveraged position remains. A stop-out applies at or below 50%, even with reminders only. It closes the oldest new leveraged position first and rechecks the level after each exit fee until the level exceeds 50% or no leveraged position remains. Entry order breaks timestamp ties. This rule never liquidates 1:1 or legacy positions. Missing marks defer a margin decision until equity is known.
3. The simulator records each exit price, reason, fee and net result. A gap can cross both thresholds in one tick and can leave negative equity or a negative final balance. The wallet keeps the actual simulated result. New orders require enough free margin to pay both initial margin and entry fee.

### Saving and recovery

The quote clock waits during a wallet write. A single triggering quote produces one wallet update for all resulting exits. PipWise saves the associated marks before saving the account’s wallet and blocks overlapping submissions. A failed manual write leaves the prior wallet in place. A failed automatic write keeps the price on hold and retries after five seconds or on a user retry.

On relaunch the restored wallet is checked against the saved quote before prices advance. If only the triggering marks reached disk, the pending positions settle against those marks. If the wallet also reached disk, already closed positions cannot settle again. If storage failed before either write and the process ended, only the last durable wallet and market state can be recovered. PipWise does not invent unseen quotes. Missing or corrupt saved prices for moving positions stop restoration until recovery.

Older positions retain their original units, recorded fees, journals and prices. An absent contract version uses 1:1 and full entry exposure as the reserved amount. Existing reminders never become automatic. New practice positions store version, lots, units, leverage, initial margin and the explicit exit choice. Backups validate these fields and preserve them through restore. Cloud backups containing the new fields require the matching backend validator.

The guided tutorial, virtual challenge and decision replay use separate 1:1 wallets. Existing fills and replay logs retain their exact quantities. Unfilled tutorial drafts must meet the current grid before submission. Replay retains its revealed-open and candle rules, including exclusion of ambiguous outcomes described in the [replay guide](REPLAY.md).

## Position-size calculator

The calculator uses a user-entered USD risk budget, side, distance in quote-price units, the selected leverage and current free margin. It computes a hypothetical exit one stop distance from the entry, converts USD/JPY at that stop, and includes both fees. It rounds down to a valid lot step that fits both the estimated loss budget and the margin plus entry fee. It explains when even the minimum fails. The order ticket expresses the stop estimate as a percentage of equity before entry. Gaps can make actual simulated losses larger. The calculator cannot submit an order.
