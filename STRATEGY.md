# Strategy audit — Polar Night SOL Hourly Sprint, revision 5

## Audit lawan cutoff board (data server, 2026-12-17 ~07:20Z)

- Cutoff paid-5 board: **+$3,141.975**, 366 trades, 7 assets,
  drawdown 0.0032. Paid places 5, fee $0, deadline
  2026-12-18T00:00:00Z (tepat reset; submit hari ini, tanpa waiter).
- Entry kita di board (revision 3): rank 47, **+$1,202.599**,
  36 trades, 4 assets. Gap board ke cutoff: **−$1,939.376**.
- Revision 4 accepted, belum tampil di board: belum terbukti.
  Grade-local dev-nya +$1,236.49, 50 trades, 6 symbols.
- Board menilai dev window 136 bar yang sudah terbit; final
  diranking di 3 hari UTC segar yang direkam sesudah entry tutup.
  Jadwal yang di-fit ke bar dev tidak punya pegangan di final.
  Yang bisa dibawa adalah struktur cutoff: rotasi padat, semua
  7 aset, drawdown kecil, compounding. Revision 5 menyalin
  struktur itu secara kausal, bukan jadwalnya. Angka lokal di
  bawah alat iterasi, bukan prediksi rank.

## Metode menutup gap

Revision 3/4 kalah struktur: 36–50 trades, seat rotasi kecil,
cash sering idle. Revision 5 menekan tiga hal sekaligus:

- Dense rotation diperkeras: seat 12% -> **18% equity**
  compounding, trigger 8h dip −1.35% -> **−1.5%** (−1.275%
  trio low-vol JITOSOL/SOL/WETH), gate breadth >= 3 -> **>= 2**
  dari 7 simbol 24h >= −0.5% (SOL 24h >= −2.5% tetap), reserve
  cash 20%, TP +1.5%, stop −1.7%, hold 8 bar, maks 7 seat.
  Seat lebih besar di dip yang lebih dalam: edge per seat naik,
  bukan jumlah seat yang dipaksa.
- **Micro rotation lane** baru: seat **0.8% equity** compounding
  di simbol yang bebas dari core/dense, dip 3h −0.8% (−0.68%
  low-vol), gate breadth >= 3, reserve 15%, TP +0.6%, stop
  −0.8%, hold 6 bar. Ini lane kepadatan: simbol idle tetap
  berputar tiap beberapa bar dengan seat cukup kecil sehingga
  biaya round trip (~30–35 bps) terbatas.
- Core washout + quiet sleeve tidak berubah dari revision 4:
  itu mesin PnL-nya (seat 24.9%, breakeven arm +1.5%, 6 seat).

Kepadatan literal cutoff (300+ trades) diuji langsung dan kalah:
churn lane tanpa gate di seat 1% mencapai 188–242 fills dev tapi
memotong dev PnL $167–$243 dan rolling median $22–$49, karena
dip dangkal tidak punya edge sesudah fee 10 bps + slippage 5 bps
per sisi + impact pool. Tranche scale-in dan partial take-profit
juga diuji: median rolling naik sedikit, dev dan mean turun,
worst memburuk. Yang dikirim adalah konfigurasi terpadat yang
tetap menaikkan profil rolling, bukan hitungan trade mentah.

Semua kausal: keputusan di bar k fill di open bar k+1, cap
max_slippage menolak buy yang gap-up melewati close keputusan,
tanpa lookahead, tanpa jadwal bar dev.

## Verifikasi resmi (grade-local, kit c2a96242, process driver)

- Net PnL dev **+$1,297.55** (revision 4: +$1,236.49; +$61.06)
- 66 trades, 6 symbols, win rate 75.8%, max drawdown 3.86%,
  exposure 42.5%, fees $98.19, 2 rejected, guardrails met
- At 2x fees: +$1,197.52
- Dua eksekusi mereproduksi action log byte-identical.
- Gap ke cutoff board +$3,141.975 di dev: **−$1,844.43**.
  Sisa gap itu overfit jadwal dev di cutoff, bukan target
  kausal; final window belum ada.

Angka replica lokal (rolling 72h) hanya alat iterasi. Angka
board di atas catatan server; revision 5 lolos paid atau tidak
diputuskan di final window, tidak diklaim di sini.
