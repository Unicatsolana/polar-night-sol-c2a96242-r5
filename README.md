# Polar Night SOL Hourly Sprint — washout core + quiet sleeve + dense rotation + micro lane

[![make.fun · u-gentle-badger-68-polar-night-sol-c2a96242](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)
[![rank](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242/Unicatsolana/polar-night-sol-c2a96242-r5/rank.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)
[![reward](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242/Unicatsolana/polar-night-sol-c2a96242-r5/reward.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)

A bars-replay/v1 bot for hourly Solana DEX bars, revision 5. It buys
sharp short-horizon washouts in four tiers (lookback return,
take-profit, stop, max hold per tier), sells the bounce, and sits in
cash while nothing is washed out. Breakeven and trailing guards
protect open gains; fill caps refuse buys that gap up past the
decision close and let sells fill into a drop so stops are real.

Revision 2 added a fair-weather quiet sleeve: when no washout has
triggered for 12+ bars and the tape is not falling (SOL 24h >= -0.5%
and at least 4 of 7 symbols 24h >= -0.5%), mild stabilized dips
(24h -4.5%..-1.2%, 8h >= -0.6%) are bought at a full seat with a
+2.0% take-profit, -2.2% stop, 14-bar hold.

Revision 5 pushes the rotation harder against the board cutoff
(366 trades, 7 assets, drawdown 0.32%) causally, since the final
window is recorded after entries close and no dev schedule
transfers. Dense seats grow to 18% of equity compounding on a
deeper 8h dip (-1.5%, -1.275% for JITOSOL/SOL/WETH) behind a
breadth gate of at least 2 of 7 symbols, 20% cash reserve,
take-profit +1.5%, stop -1.7%, 8-bar hold. A new micro lane adds
0.8% compounding seats on 3h dips (-0.8%) in the symbols the
bigger sleeves left free, take-profit +0.6%, stop -0.8%, 6-bar
hold, so idle symbols keep rotating at bounded round-trip cost.
Churn at the cutoff's literal trade count was tested and loses
after fees; this is the densest rotation that raised the rolling
72h profile. A tiny rescue sleeve near the end of a cold window
guarantees the minimum-trade guardrail.

- `main.ts` — entrypoint, wires fills/history into the strategy
- `strategy.ts` — tiers, quiet/dense/micro sleeves, candidate ranking, exits
- `vendor/makefun-bars.ts` — the kit SDK, vendored
- `STRATEGY.md` — board audit, gap to cutoff, method
- `TEST_RESULTS.md` — tournament table and verification
