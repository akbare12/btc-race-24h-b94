import { runBars } from './vendor/makefun-bars.ts';
// Vol-Scaled True-Anchor Washout Sniper V80-24h — BTC race bot (btc-race-24h-20261130-0200)
// L1 vol-scaled dip gate, L2 true-anchor LATCH arming, L3 trough+rebound trigger,
// L4 staged entry & exit: 3 bar x $281 (total $843); exit via hard stop -145 bps,
// take-profit +245 bps, or trailing once peak gain >= +130 bps and gain gives back
// >= 80 bps from the peak. Sell-all uses held.qty in full — never a qty derived
// from a truncated value (dust-position trap: leftover dust qty keeps holding true
// forever and blocks the flat-only probe/arming logic).
// L5 insurance micro-buy. All money math is BigInt-vs-BigInt (suffix n on literals).
const MIC = 1_000_000n, KV = 3.7, OFF = 78, TP = 245, SL = 145, CHUNK = 281n * MIC;
const STAGES = 3, COOL = 120, MAXSHOT = 2, WIN_LO = 60, WIN_HI = 1350, INS_BAR = 1436;
let SYM = ''; const closes: number[] = []; const rets: number[] = [];
let open0 = 0, armed = false, trough = 0, troughBar = -1, entering = false, entered = false, stage = 0;
let pendId = '', stageBar = -1, attempt = 0, lastFillBar = -1, shots = 0, lastSell = -1e9;
let peak = 0n, trades = 0, doneIns = false, exitPend = '';
const sma = (n: number) => { const a = closes.slice(-n); return a.reduce((s, x) => s + x, 0) / a.length; };
const mx = (n: number) => Math.max(...closes.slice(-n));
function vol60(): number { const a = rets.slice(-120); const m = a.reduce((s, x) => s + x * x, 0) / a.length; return Math.sqrt(m) * Math.sqrt(60) * 10000; }
await runBars({
  onHello(s) { const ks = [...s.symbols.keys()]; SYM = ks.find((k) => k.includes('BTC')) ?? ks[0] ?? ''; },
  onBatch(s, b) {
    const bar = s.latest.get(SYM); if (!bar || !SYM) return [];
    const pos = s.seq, i = pos - s.warmupBars, c = Number(bar.c);
    if (closes.length === 0) open0 = Number(bar.o);
    if (closes.length) rets.push(Math.abs(c / closes[closes.length - 1] - 1));
    closes.push(c);
    for (const f of b.fills) {
      if (f.status !== 'filled') { if (f.client_id === pendId) pendId = ''; if (f.client_id === exitPend) exitPend = ''; continue; }
      trades++;
      if (f.side === 'sell') { armed = false; entering = false; entered = false; stage = 0; pendId = ''; exitPend = ''; lastSell = i; peak = 0n; }
      else if (f.client_id === pendId) { stage++; lastFillBar = pos; pendId = ''; attempt = 0; if (stage === 1) shots++; }
    }
    if (s.warmingUp || i < 0) return [];
    const held = s.positions.get(SYM); const qty = held?.qty ?? 0n;
    if (qty > 0n && held) {
      const val = s.value(SYM, qty); const gain = ((val - held.cost) * 10000n) / held.cost;
      if (gain > peak) peak = gain;
      if (exitPend !== '') return [];
      if (gain <= -BigInt(SL) || gain >= BigInt(TP) || (peak >= 130n && gain <= peak - 80n)) {
        const id = `x${i}`; exitPend = id;
        return [{ side: 'sell', symbol: SYM, qty: held.qty, max_slippage_bps: 100, client_id: id }];
      }
      if (entering && stage < STAGES && pendId === '') {
        if (i - stageBar > 10) { entering = false; stage = 0; armed = false; return []; }
        const id = `c${i}s${stage}a${attempt++}`; pendId = id; stageBar = i;
        return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: id }];
      }
      return [];
    }
    if (entering) {
      if (stage >= STAGES) { entering = false; stage = 0; return []; }
      if (pendId === '') {
        if (i - stageBar > 10) { entering = false; stage = 0; armed = false; return []; }
        const id = `c${i}s${stage}a${attempt++}`; pendId = id; stageBar = i;
        return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: id }];
      }
      return [];
    }
    if (i >= WIN_LO && i <= WIN_HI && shots < MAXSHOT && i - lastSell >= COOL) {
      const v60 = vol60(); const dyn = Math.max(130, KV * v60); const hi = mx(480);
      const drop = ((hi - c) / hi) * 10000; const anchor = Math.min(open0, sma(360));
      if (!armed) {
        if (drop >= dyn && c <= anchor * (1 - OFF / 10000)) { armed = true; trough = c; troughBar = closes.length - 1; }
      } else {
        if (c < trough) { trough = c; troughBar = closes.length - 1; }
        const rb = ((c - trough) / trough) * 10000;
        const r5 = closes.length >= 6 ? c - closes[closes.length - 6] : -1;
        const r30 = closes.length >= 31 ? ((c - closes[closes.length - 31]) / closes[closes.length - 31]) * 10000 : -999;
        if (!entered && closes.length - 1 - troughBar >= 8 && rb >= 20 && r5 > 0 && r30 >= -40) {
          entering = true; entered = true; stage = 0; attempt = 0;
          const id = `c${i}s0a0`; pendId = id; stageBar = i;
          return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: id }];
        }
      }
    }
    if (i === INS_BAR && trades === 0 && !doneIns && s.cash >= 2n * MIC) {
      doneIns = true;
      return [{ side: 'buy', symbol: SYM, notional_quote_units: 1500000n, max_slippage_bps: 100, client_id: 'm1436' }];
    }
    return [];
  },
});
