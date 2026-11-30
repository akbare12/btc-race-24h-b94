# Vol-Scaled True-Anchor Washout Sniper V80-24h — BTC race bot (btc-race-24h-20261130-0200)

Sniper washout 24 jam untuk `btc-race-24h-20261130-0200`: menembak hanya saat BTC jatuh
dalam-dalam ke bawah anchor sejati lalu rebound dari trough. Bukan scalper aktif.

## Cara kerja (5 layer)

1. **L1 — Vol-scaled threshold:** `vol60 = RMS(120 return absolut 1m) × sqrt(60)`,
   `dyn_dip = max(130 bps, 3.7 × vol60)`, `drop_hi` dari high 8 jam (480 bar).
2. **L2 — True-anchor arming (LATCH):** `anchor = min(open sesi, SMA360)`; arming saat
   `drop_hi ≥ dyn_dip` DAN harga ≤ `anchor × (1 − 78/10000)`. Sekali armed, setup hidup
   dan trough terus lacak low baru sampai trigger kena; latch reset HANYA saat sell fill.
   Jendela bar 60–1350, maks 2 tembakan, cooldown 120 bar.
3. **L3 — Trough + rebound trigger:** lacak trough selama armed; buy saat
   `bar − trough_bar ≥ 8`, rebound ≥ +20 bps, `r5 > 0`, `r30 ≥ −40` bps.
4. **L4 — Staged entry & exit:** 3 bar × $281/bar (total $843); exit lewat hard stop
   −145 bps, take-profit +245 bps, atau trailing (aktif ≥ +130 bps, keluar saat turun
   ≥ 80 bps dari peak). Entry bertahap satu chunk per bar, fill di-match pakai
   `client_id` eksplisit (`c<bar>s<stage>a<attempt>`), retry max 10 bar. Sell-all
   pakai `held.qty` penuh (tanpa dust — qty jual tidak pernah dihitung dari value
   yang sudah di-truncate, supaya tidak ada sisa debu yang mengunci posisi).
5. **L5 — Guardrail:** bar 1436, kalau belum ada trade terisi sama sekali, micro-buy $1.50.

## Parameter varian V80-24h

`k_vol 3.7`, `anchor −78`, `TP +245`, `SL −145` (disimpan positif, exit `gain <= -SL`),
`stages 3`, `trough 8`, `rebound +20`, `trailing +130/80`, `cooldown 120`, `max_shots 2`,
`chunk $281/bar` (unik — pembeda action log vs $333 utama dan $282 b93).

Bot deterministik penuh (tanpa clock, env, atau random); protokol `agent-fun/bars-replay/v1`
via `vendor/makefun-bars.ts` (SDK kit, byte-for-byte). Node 22, TypeScript erasable, stdlib only.
