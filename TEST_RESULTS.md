# Test results — u-gentle-badger-68-polar-night-sol-c2a96242 (Polar Night SOL Hourly Sprint), revision 5

Paid places: 5. Fee $0. Deadline 2026-12-18T00:00Z (tepat reset,
submit 17 Des, tanpa waiter). Harness bars-replay/v1, capital
$10,000, max weight 2500 bps, max 10 open positions, 16
orders/bar, fee 10 bps, slippage 5 bps, guardrails >=8 trades
dan <=25% max drawdown, prize hanya di atas buy-and-hold.
Submission rule Force_Last: entry ini menggantikan revision 4
sebagai entry final. Final adalah window 72h segar sesudah entry
tutup (cold start), jadi jadwal dev tidak transfer. Audit board
dan metode: STRATEGY.md.

## Metode

Replica lokal ekonomi harness (fill open bar berikutnya, slippage
5 bps, impact constant-product, fee 10 bps, cap slippage dari
close keputusan, flatten di close terakhir). Replica mereproduksi
revision 4 persis (dev +$1,236.42 sim vs +$1,236.49 resmi, 50
fills) dan revision 5 (dev +$1,297.49 sim vs +$1,297.55 resmi,
66 fills). Rolling = 65 window 72h cold-start di dalam tape dev.
Angka lokal alat iterasi saja; angka board catatan server.

Varian diuji: grid dense (lookback 3–8, trigger 0.4–1.5%, seat
3–20%, TP/stop/hold, gate breadth, reserve, cap buy/sell);
micro lane di atas dense (seat 0.8–4%, lookback 2–6, trigger
0.2–1.0%); churn tanpa gate menuju 300 fills; tranche scale-in
dan partial take-profit. Churn 188–242 fills memotong dev
$167–$243 dan median rolling $22–$49. Konfigurasi kirim adalah
yang terpadat yang tetap menaikkan dev dan mean rolling:
dense 18%/trigger 1.5%/breadth >= 2 plus micro 0.8%/3h
dip 0.8%/TP 0.6%/hold 6. Tetangga parameter (seat dense
16–20%, trigger 1.4–1.6%, seat micro 0.6–1.2%, TP micro
0.5–0.7%, hold 5–7) berada dalam ~$35 dev dan median rolling
$151–$155: plateau, bukan tepi jurang.

## Turnamen (sim lokal)

| Varian | Dev $ | Roll med $ | Roll mean $ | Worst $ | Pos | Fills dev |
|---|---:|---:|---:|---:|---:|---:|
| Revision 4 (dense 12%) | 1,236 | 154 | 227 | -47 | 60/65 | 50 |
| Dense upgrade saja (18%, trig 1.5%, breadth 2) | 1,290 | 157 | 247 | -34 | 61/65 | 48 |
| **Revision 5: dense upgrade + micro lane** | **1,297** | **154** | **245** | **-92** | **59/65** | **66** |
| Churn tanpa gate, seat 1% (188 fills) | 1,123 | 135 | 214 | -87 | 57/65 | 188 |
| Churn tanpa gate, seat 1% (242 fills) | 1,054 | 109 | 200 | -73 | 54/65 | 242 |

## Verifikasi resmi

Grade-local (kit c2a96242, `--driver process`, worktree), dua
eksekusi byte-identical:

- Net PnL dev **+$1,297.55** (revision 4: +$1,236.49; +$61.06)
- 66 trades, 6 symbols, win rate 75.8%, max drawdown 3.86%,
  exposure 42.5%, fees $98.19, 2 rejected, guardrails met
- At 2x fees: +$1,197.52
- Gap ke cutoff board paid-5 +$3,141.975: **-$1,844.43** di dev.
  Tidak ada varian kausal yang diuji mendekati cutoff itu;
  yang berdagang sedekat kepadatan board kehilangan paling
  banyak. Klaim kandidat hanya dari angka board sesudah submit.
