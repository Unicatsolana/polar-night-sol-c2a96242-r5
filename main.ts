// Polar Night SOL Hourly Sprint entry (bars-replay/v1), revision 5.
// Washout dip buyer, fair-weather quiet sleeve, a dense rotation
// sleeve across all 7 assets (breadth-gated 8h dips at 18%-of-equity
// compounding seats, 20% cash reserve kept for washout seats), and a
// micro rotation lane (0.8% seats on 3h dips) that keeps the symbols
// the bigger sleeves left free rotating. See strategy.ts/STRATEGY.md.
// Orders decided on a bar fill at the next bar's open; entry price and
// tier for a position are learned from the fills the next batch carries.
// (fill.fill_bar is a timestamp, so age is counted in batch seq.)

import { runBars, type OrderInput } from './vendor/makefun-bars.ts';
import {
  DENSE, DENSE_TIER, MICRO, MICRO_TIER, PARAMS, QUIET, QUIET_TIER,
  RESCUE_TIER, candidates, denseCandidates, lookbackReturn,
  microCandidates, quietCandidates, shouldExit,
  type Held, type Tier,
} from './strategy.ts';

const history = new Map<string, number[]>(); // closes per symbol, oldest first
const held = new Map<string, Held>();
const pendingTier = new Map<string, Tier>(); // buy decided, fill not yet seen
let fills = 0;
let lastDipLocal = -1; // local bar of the last washout buy order

await runBars({
  onBatch(state, batch) {
    // Learn from fills first: buys open a tracked position, sells close one.
    for (const fill of batch.fills) {
      if (fill.status !== 'filled') {
        if (fill.side === 'buy') pendingTier.delete(fill.symbol);
        continue;
      }
      fills += 1;
      if (fill.side === 'buy') {
        const tier = pendingTier.get(fill.symbol) ?? RESCUE_TIER;
        pendingTier.delete(fill.symbol);
        held.set(fill.symbol, {
          tier, entryPrice: Number(fill.price), entryBar: state.seq, peak: 0,
        });
      } else {
        held.delete(fill.symbol);
      }
    }
    for (const bar of batch.bars) {
      const closes = history.get(bar.symbol) ?? [];
      closes.push(Number(bar.c));
      history.set(bar.symbol, closes);
    }
    if (state.warmingUp) return [];

    const orders: OrderInput[] = [];
    const symbols = state.hello.symbols.map((s) => s.symbol);

    // Exits first, full position, wide enough cap that stops fill.
    const selling = new Set<string>();
    for (const [symbol, pos] of held) {
      const close = state.close(symbol);
      const position = state.positions.get(symbol);
      if (close === null || !position || position.qty === 0n) continue;
      if (shouldExit(pos, Number(close), state.seq)) {
        orders.push({
          side: 'sell', symbol, qty: position.qty,
          max_slippage_bps: PARAMS.sellCapBps,
        });
        selling.add(symbol);
      }
    }

    // Entries: one full seat per candidate while cash and room allow.
    const seat = (state.equity * BigInt(PARAMS.seatBps)) / 10000n;
    let room = PARAMS.maxPositions - (held.size - selling.size);
    let spent = 0n;
    const cashCoversSeat = () =>
      Number(state.cash - spent) >= Number(seat) * PARAMS.cashFrac;
    if (room > 0 && seat > 0n && cashCoversSeat()) {
      const heldSet = new Set(held.keys());
      for (const cand of candidates(symbols, history, heldSet)) {
        if (room <= 0 || !cashCoversSeat()) break;
        const notional = seat < state.cash - spent ? seat : state.cash - spent;
        if (notional < BigInt(state.hello.fees.min_notional_quote_units)) continue;
        orders.push({
          side: 'buy', symbol: cand.symbol, notional_quote_units: notional,
          max_slippage_bps: PARAMS.buyCapBps,
        });
        pendingTier.set(cand.symbol, cand.tier);
        spent += seat;
        room -= 1;
        lastDipLocal = state.seq - state.warmupBars;
      }
    }

    // Quiet sleeve: fair-weather mild dips when no washout has
    // triggered for a while. Full seat, same cash/room rules.
    const localNow = state.seq - state.warmupBars;
    if (room > 0 && localNow - lastDipLocal >= QUIET.afterBars) {
      const heldSet = new Set(held.keys());
      let quietHeld = 0;
      for (const pos of held.values()) if (pos.tier.name === 'quiet') quietHeld += 1;
      for (const symbol of quietCandidates(symbols, history, heldSet)) {
        if (room <= 0 || quietHeld >= QUIET.maxPositions) break;
        if (orders.some((o) => o.symbol === symbol)) continue;
        if (!cashCoversSeat()) break;
        const notional = seat < state.cash - spent ? seat : state.cash - spent;
        if (notional < BigInt(state.hello.fees.min_notional_quote_units)) continue;
        orders.push({
          side: 'buy', symbol, notional_quote_units: notional,
          max_slippage_bps: PARAMS.buyCapBps,
        });
        pendingTier.set(symbol, QUIET_TIER);
        spent += seat;
        room -= 1;
        quietHeld += 1;
      }
    }

    // Dense rotation sleeve: breadth-gated 8h dips at 12% seats.
    // Runs after core and quiet so it never takes a washout seat, and
    // only while cash after the buy still covers 20% of equity.
    {
      const heldSet = new Set(held.keys());
      let denseHeld = 0;
      for (const pos of held.values()) if (pos.tier.name === 'dense') denseHeld += 1;
      const amt = (state.equity * BigInt(DENSE.fracBps)) / 10000n;
      const reserve = Number(state.equity) * DENSE.cashReserveFrac;
      for (const symbol of denseCandidates(symbols, history, heldSet)) {
        if (denseHeld >= DENSE.maxPositions) break;
        if (orders.some((o) => o.symbol === symbol)) continue;
        const openAfter = held.size - selling.size +
          orders.filter((o) => o.side === 'buy').length;
        if (openAfter >= 7) break;
        if (Number(state.cash - spent - amt) < reserve) break;
        if (Number(state.cash - spent) < Number(amt) * PARAMS.cashFrac) break;
        if (amt < BigInt(state.hello.fees.min_notional_quote_units)) continue;
        orders.push({
          side: 'buy', symbol, notional_quote_units: amt,
          max_slippage_bps: PARAMS.buyCapBps,
        });
        pendingTier.set(symbol, DENSE_TIER);
        spent += amt;
        denseHeld += 1;
      }
    }

    // Micro rotation lane: 0.8% compounding seats on 3h dips in the
    // symbols core/dense left free, 15% cash reserve kept. Density
    // without staking the account on shallow dips.
    {
      const heldSet = new Set(held.keys());
      let microHeld = 0;
      for (const pos of held.values()) if (pos.tier.name === 'micro') microHeld += 1;
      const amt = (state.equity * BigInt(MICRO.fracBps)) / 10000n;
      const reserve = Number(state.equity) * MICRO.cashReserveFrac;
      for (const symbol of microCandidates(symbols, history, heldSet)) {
        if (microHeld >= MICRO.maxPositions) break;
        if (orders.some((o) => o.symbol === symbol)) continue;
        const openAfter = held.size - selling.size +
          orders.filter((o) => o.side === 'buy').length;
        if (openAfter >= 7) break;
        if (Number(state.cash - spent - amt) < reserve) break;
        if (Number(state.cash - spent) < Number(amt) * PARAMS.cashFrac) break;
        if (amt < BigInt(state.hello.fees.min_notional_quote_units)) continue;
        orders.push({
          side: 'buy', symbol, notional_quote_units: amt,
          max_slippage_bps: PARAMS.buyCapBps,
        });
        pendingTier.set(symbol, MICRO_TIER);
        spent += amt;
        microHeld += 1;
      }
    }

    // Rescue: a cold final window may never wash out; tiny buys of the
    // weakest symbol keep the 8-trade guardrail without real exposure.
    const localBar = state.seq - state.warmupBars;
    if (
      localBar >= PARAMS.rescueBar && localBar <= PARAMS.rescueLastBar &&
      fills + orders.length < PARAMS.rescueTarget
    ) {
      const busy = new Set([...held.keys(), ...orders.map((o) => o.symbol)]);
      const flat = symbols.filter((s) => !busy.has(s));
      if (flat.length > 0 && state.cash > 100_000_000n) {
        let weakest = flat[0];
        let weakestRet = Infinity;
        for (const s of flat) {
          const r = lookbackReturn(history.get(s) ?? [], RESCUE_TIER.lookback) ?? 0;
          if (r < weakestRet) { weakestRet = r; weakest = s; }
        }
        const frac = (state.equity * BigInt(Math.round(PARAMS.rescueFrac * 10000))) / 10000n;
        const notional = frac > 2_000_000n ? frac : 2_000_000n;
        orders.push({
          side: 'buy', symbol: weakest, notional_quote_units: notional,
          max_slippage_bps: PARAMS.rescueCapBps,
        });
        pendingTier.set(weakest, RESCUE_TIER);
      }
    }

    return orders.slice(0, state.hello.caps.max_orders_per_bar);
  },
});

