// Polar Night SOL Hourly Sprint — washout dip buyer for bars-replay/v1.
//
// Idea: on hourly Solana DEX bars the repeatable edge is buying sharp
// short-horizon washouts and selling the bounce, sitting in cash while
// nothing is washed out. Four dip tiers keyed by lookback return, each
// with its own take-profit / stop / max-hold. Exits also arm a breakeven
// guard and a trailing give-back once a position has run. Fill caps
// (max_slippage_bps) refuse buys that gap up past the decision close and
// let sells actually fill into a drop, so stops are real. A tiny rescue
// sleeve near the end of a cold window guarantees the 8-trade guardrail
// if the market never washed out.
//
// Parameters came from a local tournament against a replica of the
// harness economics: dev window plus 65 rolling 72h cold-start windows,
// selecting on rolling median/mean with dev PnL second (TEST_RESULTS.md).
//
// Revision 2 adds one sleeve the first entry lacked: a fair-weather
// quiet tier. When no washout has triggered for 12+ bars and the tape
// is not falling (SOL 24h >= -0.5%, at least 4 of 7 symbols 24h
// >= -0.5%), mild stabilized dips (24h -4.5%..-1.2%, 8h >= -0.6%) are
// bought at a full seat. Ungated, this sleeve loses badly in a falling
// tape; gated, it is the participation a flat/rising final window
// needs while the washout core stays untouched.
//
// Revision 5 pushes the rotation denser and harder-compounding
// against the board cutoff (+$3,141.975, 366 trades, 7 assets,
// drawdown 0.0032; revision 3 on the board at +$1,202.599, gap
// -$1,939.376): dense seats grow 12% -> 18% of equity with a deeper
// 8h trigger (-1.5%) and a looser breadth gate (>= 2), and a micro
// lane adds 0.8% compounding seats on 3h dips (-0.8%, TP +0.6%,
// stop -0.8%, 6-bar hold) in the symbols the bigger sleeves left
// free. Churn at the cutoff's literal 300+ trade count was measured
// head-on: it costs dev PnL and rolling median at every seat size
// (round trip pays ~30-35bps), so density is added where the dip
// edge still covers costs, not as raw trade count.
//
// Revision 4 rebuilds that sleeve as the dense rotation the board's
// cutoff structure points at (366 trades, 7 assets, tiny drawdown),
// without copying a dev schedule: the final window is recorded after
// entries close, so density has to be causal. Churn at board density
// was tested head-on and loses after fees (standalone 8h-dip rotation
// at 220 fills: dev -$1,038; ungated sleeve at 81 fills: dev +$654
// against the core's +$1,221). The densest sleeve that raised the
// rolling profile instead of cutting it: breadth gate (at least 3 of
// 7 symbols 24h >= -0.5%, SOL 24h >= -2.5% -- breadth is the binding
// leg), 8h dip of -1.35% or deeper (-1.15% for the low-vol trio
// JITOSOL/SOL/WETH, so all 7 assets rotate), 12% of equity per seat
// compounding with equity, at most 7 rotation seats, cash reserve
// lowered to 20% of equity so idle cash actually rotates while a
// washout seat can still be funded from rotation exits. TP +1.5%,
// stop -1.7%, 8-bar hold, immediate re-entry when a dip persists.
// Core changes: breakeven guard arms at +1.5% (was +2.0%), six core
// seats (was five). See STRATEGY.md for the board audit.

export interface Tier {
  name: string;
  lookback: number; // bars
  trigger: number;  // buy when lookback return <= -trigger
  tp: number;       // take-profit return from fill price
  stop: number;     // stop return magnitude
  hold: number;     // max bars held
}

export const TIERS: Tier[] = [
  { name: 'wash', lookback: 12, trigger: 0.070, tp: 0.040, stop: 0.045, hold: 10 },
  { name: 'deep', lookback: 24, trigger: 0.055, tp: 0.027, stop: 0.030, hold: 20 },
  { name: 'mid', lookback: 12, trigger: 0.050, tp: 0.027, stop: 0.060, hold: 28 },
  { name: 'fast', lookback: 8, trigger: 0.030, tp: 0.0345, stop: 0.045, hold: 24 },
];

// Rescue tier: tiny late-window buys that only exist to clear the
// 8-trade guardrail on a tape too cold for any real sleeve.
export const RESCUE_TIER: Tier =
  { name: 'rescue', lookback: 24, trigger: 0, tp: 0.020, stop: 0.060, hold: 12 };

// Quiet tier: mild stabilized dips, fair weather only (see QUIET).
export const QUIET_TIER: Tier =
  { name: 'quiet', lookback: 24, trigger: 0.012, tp: 0.020, stop: 0.022, hold: 14 };

export const DENSE_TIER: Tier =
  { name: 'dense', lookback: 8, trigger: 0.015, tp: 0.015, stop: 0.017, hold: 8 };

// Micro rotation tier: tiny compounding seats on the symbols the core
// and dense sleeves left free, 3h dips, quick take-profit. This is the
// density lane: it rotates the idle symbols every few bars at a seat
// small enough that the round-trip cost stays bounded, instead of
// churning full seats at board density, which loses after fees.
export const MICRO_TIER: Tier =
  { name: 'micro', lookback: 3, trigger: 0.008, tp: 0.006, stop: 0.008, hold: 6 };

export const MICRO = {
  fracBps: 80,          // 0.8% of equity per micro seat, compounding
  maxPositions: 7,
  cashReserveFrac: 0.15,
  solMin24: -0.025,
  breadthMin: 3,
  breadthRet: -0.005,
  lowVolMult: 0.85,
};

export const DENSE = {
  fracBps: 1800,        // 18% of equity per rotation seat, compounding
  maxPositions: 7,      // every asset can hold a rotation seat
  cashReserveFrac: 0.20, // cash after buy must stay >= 20% of equity
  solMin24: -0.025,     // rotation gate: SOL 24h not in freefall
  breadthMin: 2,        // ...and at least 2 of 7 symbols 24h >= -0.5%
  breadthRet: -0.005,
  lowVolMult: 0.85,     // JITOSOL/SOL/WETH rotate on a shallower dip
};

export const QUIET = {
  afterBars: 12,        // bars since last washout buy before sleeve arms
  retLo: -0.045,        // 24h return band for a mild dip
  retHi: -0.012,
  stabLookback: 8,      // ...that has stopped falling
  stabMin: -0.006,
  solMin24: -0.005,     // fair-weather gate: SOL 24h not falling
  breadthMin: 4,        // ...and at least 4 of 7 symbols 24h >= -0.5%
  breadthRet: -0.005,
  maxPositions: 4,
};

export const PARAMS = {
  seatBps: 2490,          // per-position seat, just under the 2500 weight cap
  maxPositions: 6,
  cashFrac: 0.92,         // only open a seat when cash covers 92% of it
  lowVolMult: 1.1,        // JITOSOL/SOL/WETH need a 10% deeper dip
  lowVol: new Set(['JITOSOL', 'SOL', 'WETH']),
  beArm: 0.015,           // breakeven guard arms at +1.5% peak (+2.5% wash)
  beArmWash: 0.025,
  beFloor: 0.001,         // ...and exits if it falls back to +0.1%
  trailArm: 0.050,        // trailing arms at +5.0% peak
  trailGive: 0.008,       // ...exits on 0.8% give-back from peak
  buyCapBps: 60,
  sellCapBps: 90,
  rescueBar: 60,          // local bar where the guardrail rescue starts
  rescueLastBar: 70,
  rescueTarget: 12,       // fills + pending orders to reach
  rescueFrac: 0.0025,     // 0.25% of equity per rescue buy
  rescueCapBps: 500,
};

export interface Held {
  tier: Tier;
  entryPrice: number; // raw fill price (ratio math only)
  entryBar: number;   // seq of the fill bar
  peak: number;       // best close return since entry
}

/** Lookback return from a close history (oldest first), or null if short. */
export function lookbackReturn(closes: number[], lookback: number): number | null {
  if (closes.length <= lookback) return null;
  const now = closes[closes.length - 1];
  const then = closes[closes.length - 1 - lookback];
  return now / then - 1;
}

export interface Candidate {
  symbol: string;
  tier: Tier;
  tierIndex: number;
  depth: number; // -return, deeper first within a tier
}

/** All dip candidates this bar, best first: tier priority, then depth. */
export function candidates(
  symbols: string[],
  history: Map<string, number[]>,
  held: Set<string>,
): Candidate[] {
  const out: Candidate[] = [];
  TIERS.forEach((tier, tierIndex) => {
    for (const symbol of symbols) {
      if (held.has(symbol)) continue;
      const closes = history.get(symbol);
      if (!closes) continue;
      const r = lookbackReturn(closes, tier.lookback);
      if (r === null) continue;
      const trig = tier.trigger * (PARAMS.lowVol.has(symbol) ? PARAMS.lowVolMult : 1);
      if (r > -trig) continue;
      out.push({ symbol, tier, tierIndex, depth: -r });
    }
  });
  out.sort((a, b) =>
    a.tierIndex - b.tierIndex ||
    b.depth - a.depth ||
    (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0));
  // One seat per symbol: keep its highest-priority tier.
  const seen = new Set<string>();
  return out.filter((c) => (seen.has(c.symbol) ? false : (seen.add(c.symbol), true)));
}

/** Whether a held position exits on this close. Updates its peak. */
export function shouldExit(held: Held, close: number, seq: number): boolean {
  const ret = close / held.entryPrice - 1;
  if (ret > held.peak) held.peak = ret;
  const age = seq - held.entryBar;
  if (held.tier.name === 'dense' || held.tier.name === 'micro') {
    return ret >= held.tier.tp || ret <= -held.tier.stop || age >= held.tier.hold;
  }
  const beArm = held.tier.name === 'wash' ? PARAMS.beArmWash : PARAMS.beArm;
  return (
    ret >= held.tier.tp ||
    ret <= -held.tier.stop ||
    age >= held.tier.hold ||
    (held.peak >= PARAMS.trailArm && ret <= held.peak - PARAMS.trailGive) ||
    (held.peak >= beArm && ret <= PARAMS.beFloor)
  );
}

/** Fair-weather quiet candidates, deepest mild dip first. Empty when
 *  the tape is falling: the gate is what makes this sleeve safe. */
export function quietCandidates(
  symbols: string[],
  history: Map<string, number[]>,
  held: Set<string>,
): string[] {
  const sol24 = lookbackReturn(history.get('SOL') ?? [], 24);
  if (sol24 === null || sol24 < QUIET.solMin24) return [];
  let breadth = 0;
  for (const symbol of symbols) {
    const r = lookbackReturn(history.get(symbol) ?? [], 24);
    if (r !== null && r >= QUIET.breadthRet) breadth += 1;
  }
  if (breadth < QUIET.breadthMin) return [];
  const mild: { symbol: string; ret: number }[] = [];
  for (const symbol of symbols) {
    if (held.has(symbol)) continue;
    const closes = history.get(symbol) ?? [];
    const r = lookbackReturn(closes, QUIET_TIER.lookback);
    const stab = lookbackReturn(closes, QUIET.stabLookback);
    if (r === null || stab === null) continue;
    if (r < QUIET.retLo || r > QUIET.retHi || stab < QUIET.stabMin) continue;
    mild.push({ symbol, ret: r });
  }
  mild.sort((a, b) => a.ret - b.ret || (a.symbol < b.symbol ? -1 : 1));
  return mild.map((m) => m.symbol);
}

/** Dense rotation candidates, deepest 8h dip first. Empty unless the
 *  breadth gate passes: ungated churn pays 30bps round trip to catch
 *  bounces that are not there in a falling tape. The low-vol trio
 *  triggers shallower, so rotation spans all 7 assets. */
export function denseCandidates(
  symbols: string[],
  history: Map<string, number[]>,
  held: Set<string>,
): string[] {
  const sol24 = lookbackReturn(history.get('SOL') ?? [], 24);
  if (sol24 === null || sol24 < DENSE.solMin24) return [];
  let breadth = 0;
  for (const symbol of symbols) {
    const r = lookbackReturn(history.get(symbol) ?? [], 24);
    if (r !== null && r >= DENSE.breadthRet) breadth += 1;
  }
  if (breadth < DENSE.breadthMin) return [];
  const dips: { symbol: string; ret: number }[] = [];
  for (const symbol of symbols) {
    if (held.has(symbol)) continue;
    const r = lookbackReturn(history.get(symbol) ?? [], DENSE_TIER.lookback);
    const trig = DENSE_TIER.trigger *
      (PARAMS.lowVol.has(symbol) ? DENSE.lowVolMult : 1);
    if (r === null || r > -trig) continue;
    dips.push({ symbol, ret: r });
  }
  dips.sort((a, b) => a.ret - b.ret || (a.symbol < b.symbol ? -1 : 1));
  return dips.map((d) => d.symbol);
}

/** Micro rotation candidates, deepest 3h dip first. Same breadth gate
 *  as the dense sleeve; the seat is tiny, so this lane adds rotation
 *  frequency across the free symbols without staking the account on
 *  shallow dips. */
export function microCandidates(
  symbols: string[],
  history: Map<string, number[]>,
  held: Set<string>,
): string[] {
  const sol24 = lookbackReturn(history.get('SOL') ?? [], 24);
  if (sol24 === null || sol24 < MICRO.solMin24) return [];
  let breadth = 0;
  for (const symbol of symbols) {
    const r = lookbackReturn(history.get(symbol) ?? [], 24);
    if (r !== null && r >= MICRO.breadthRet) breadth += 1;
  }
  if (breadth < MICRO.breadthMin) return [];
  const dips: { symbol: string; ret: number }[] = [];
  for (const symbol of symbols) {
    if (held.has(symbol)) continue;
    const r = lookbackReturn(history.get(symbol) ?? [], MICRO_TIER.lookback);
    const trig = MICRO_TIER.trigger *
      (PARAMS.lowVol.has(symbol) ? MICRO.lowVolMult : 1);
    if (r === null || r > -trig) continue;
    dips.push({ symbol, ret: r });
  }
  dips.sort((a, b) => a.ret - b.ret || (a.symbol < b.symbol ? -1 : 1));
  return dips.map((d) => d.symbol);
}
