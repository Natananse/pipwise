# Virtual challenge • No real funding

Open the challenge from Progress or Trade. This is a PipWise example using only simulated prices. There is no real account, firm affiliation, deposit, entry charge, reward or payout. The standard wallet, tutorial and replay do not fund the challenge.

## Example rules

Pick $5,000, $10,000 or $100,000. Edit percentages before starting, with up to two decimal places. Starting a run creates a new account ID and locks a copy of the rules. At the default $10,000 start the examples are as follows.

| Rule | Calculation | Boundary |
| --- | --- | --- |
| Daily limit | Day-start equity minus 5% of the original $10,000 | $9,500 on day one or $9,700 after a $10,200 day start |
| Static maximum loss | Original funds minus 10% of original funds | $9,000 |
| Net profit target | Original funds plus 8% of original funds | $10,800 after fees with no open positions |

Equity includes available cash, reserved collateral and open P&L. It already reflects the opening fee. Closing returns collateral, realizes the price move and charges the exit fee. Each side costs 0.02% of USD notional. Manual entry and close review use a fresh simulated snapshot on confirmation. The simulator checks spending capacity again. Duplicate confirmation of a given ticket cannot open or close twice.

A floor is breached at equality. The first breach freezes the run, timestamp, equity and all limits reached on that observation. Recovery cannot undo failure. Loss checks precede any pass, including before and after an order. All calculations retain full precision. Comparisons allow 16 times machine epsilon scaled to the amounts for floating-point roundoff. Money displayed to cents does not set the boundary. Open gains alone cannot pass.

## Time, missing marks and reports

The session clock follows device UTC. Day boundaries are 00:00 UTC. An open challenge position keeps the shared simulated market moving across tabs in the foreground. Backgrounding the app or pausing the simulated market stops ticks. The pause control also affects Trade. There are no fills during a pause. On return, the last known equity carries across midnight. The first new price is tested against that equity. A day record notes any complete days skipped between observations. No trades or intervening highs and lows are invented.

The engine checks every available simulated price event and account mutation. It keeps the latest mark, each observed day's opening and final observed equity, and up to 64 recent minute, transaction or boundary marks. The original breach evidence is separate. Gaps in the quote sequence, recovery from unavailable marks and intervals over five seconds while exposed are disclosed. A missing mark, conflicting snapshot, clock rollback or different simulated stream suspends fills and evaluation. Last verified values stay labeled until consistent marks return. Even a flat account remembers its newest observed prices in memory to reject stale opening orders. If the original stream cannot be recovered, the learner may explicitly archive that run.

The demo challenge stays inactive during sign-in and password recovery. While loading the active learner's ledger, the app retains the first 120 observed snapshots in order so that a later recovery cannot displace an early breach. If additional snapshots arrive before the ledger loads, a flat account can advance to the latest observation. If positions were open and no earlier breach was established, the app cannot verify every intervening price. It suspends that run and offers **Archive and reset**. The saved report retains the last verified equity and the number of unchecked observations. An ordinary pause emits no price changes and does not trigger this safeguard.

Only the current learner's device storage contains the ledger. Archive and reset requires confirmation. Archived accounts remain read-only, including the last marked value of any still-open positions. A retry creates a new ledger. On restore, the engine checks fill dates, retained marks and prior day closes against the account rules. If a saved ledger cannot be read or reconciled, the challenge blocks trading and keeps the original copy.

Automated checks in `tests/virtual-challenge.test.cjs` cover one- and two-floor breaches, one-cent headroom, open gains, charged fees, missing marks, rollover, paused intervals, duplicate tickets, interrupted saves, account separation, restart and archives. The installed-device checks should additionally include screen-reader output, large fonts, resuming across UTC midnight, switching tabs while holding a position, manually pausing and using Android Back during confirmation.
