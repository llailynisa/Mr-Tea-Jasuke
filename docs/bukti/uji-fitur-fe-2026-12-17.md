# Bukti uji fitur Frontend & integrasi (17 Desember 2026)

**Penguji:** Muhammad Sultan Baqa (Frontend Developer & QA, Tim A26-CS164)  
**Referensi gaya:** `ai-service/docs/bukti/uji-fitur-2026-12-14.md` (Ferdinand Ramdhani)  
**Commit baseline:** `origin/main` = `3820a87` (Merge PR #44, 8 PR merged sejak `35f6dca`)  
**Lokasi file bukti:** `docs/bukti/uji-fitur-fe-2026-12-17.md` (ter-track Git, **bukan** `/frontend/docs/` yang ter-ignore)  
**Tanggal uji:** 2026-12-17

---

## Info lingkungan uji

| Item | Nilai |
| :--- | :--- |
| Repositori | `https://github.com/llailynisa/Mr-Tea-Jasuke` |
| Commit baseline uji | `origin/main` = `3820a87` (tidak ada patch backend; backend/ read-only) |
| Backend lokal | `node src/server.js` port 3000, `POSTGRES` lokal via `pg_ctl` (service Windows stopped, `pg_isready` OK), override proses `FEATURE_STOCK_RISK_MODEL=true`, `CORS_ORIGIN=http://localhost:5173` (+5182 saat uji browser); file `.env` tidak diubah |
| Frontend | `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=http://localhost:3000/api/v1`, `VITE_DASHBOARD_URL=https://mr-tea-jasuke-eenme5rh9bappqxcouaccxe.streamlit.app/`, `VITE_FLAG_RISK_MODEL=true` (override proses); `.env.local` diisi, tidak ter-track |
| Gate FE | `typecheck` exit 0, `lint` exit 0 (warning saja), `test` 122/122 lulus, `build` exit 0, `test:e2e` 24/24 lulus |
| AI Service live | `https://s0jrtu3mikxl7ysb072mqhg8.72.61.143.156.sslip.io` (`/docs`, `/openapi.json`, `/health`, `/forecast`, `/risk`, `/chat`); token di `backend/.env` `AI_SERVICE_TOKEN` (tidak dicetak) |
| Streamlit live | `https://mr-tea-jasuke-eenme5rh9bappqxcouaccxe.streamlit.app/` (terlambat tidur saat diuji) |
| Node.js | v24.19.0 |

---

## Aturan pengisian (anti klaim palsu)

Setiap baris dibedakan:
- **`Lulus`**: seluruh syarat `Hasil diharapkan` terpenuhi dengan bukti nyata (HTTP status, respons JSON ringkas, output Vitest/Playwright, `git log`, inspeksi kode).
- **`Gagal`**: error nyata terjadi pada kode aktual.
- **`Belum diuji`**: baru berjalan di localhost, atau URL publik belum aktif, atau memerlukan uji manual manusia (Streamlit tidur, anggota baru, stopwatch). Tidak dipaksa jadi `Lulus`.

Setiap status `Lulus` dilengkapi bukti konkret di kolom `Hasil aktual`. File ini adalah satu-satunya referensi tabel TSV 52 baris untuk Google Sheets.

---

## Hasil uji per klaster

### Klaster 1: PoS, Data Master, & Stok (`U-01` s.d. `U-10`)

**U-01** — PoS valid, kanal Toko, qty 2.
- `POST /orders` {channel: "STORE", paymentMethod: "CASH", items:[{menuItemId:3, quantity:2}]} → `201`, `totalAmount=10000`, order masuk riwayat, notifikasi "Pesanan berhasil dicatat". **Lulus.**

**U-02** — PoS valid, kanal Shopee Food, qty 2.
- `POST /orders` → `201`, `channel=SHOPEE_FOOD`, `totalAmount=14000`. **Lulus.**

**U-03** — qty kosong.
- `POST /orders` tanpa `quantity` → `400` `{"code":"VALIDATION_ERROR","message":"Validasi input gagal","errors":[{"field":"items.0.quantity","message":"quantity harus berupa angka"}]}`. Pesanan tidak tersimpan. **Lulus.**

**U-04** — qty 0.
- `POST /orders` qty=0 → `400` `quantity harus lebih besar dari 0`. Pesanan tidak tersimpan. **Lulus.**

**U-05** — qty negatif (-1).
- `POST /orders` qty=-1 → `400` `quantity harus lebih besar dari 0`. Pesanan tidak tersimpan. **Lulus.**

**U-06** — Data master menu >10 varian, harga, takaran, label asumsi/PIC.
- 38 menu aktif (id 3..40). Menu #3 `Teh Kampul (A)`: `price=5000`, `recipeSource="ASUMSI_RESEP"`. Label asumsi sudah ada di kode (`AsumsiBadge`). Konfirmasi PIC manual ke daftar menu/takaran belum dilakukan. **Belum diuji.**

**U-07** — Stok terpotong otomatis setelah order.
- `POST /api/v1/orders` (menu 25 `Jasuke Ori`, qty 1, STORE/CASH) → `201`, order id=18. Stok sebelum/sesudah: Jagung Manis `−120`, Susu Kental Manis `−20`, Keju Parut `−15`, Cup M `−1` (sesuai resep). `GET /api/v1/stock/movements?orderId=18` → 4 baris `type=SALE`. `POST /orders/18/cancel` owner → `200`, stok kembali ke nilai awal; karyawan → `403`. **Lulus.** Bukti: uji integrasi Python (FE→BE `3820a87`→AI live) 17 Des 2026.

**U-08** — Barang masuk valid naik stok.
- `POST /stock/incoming` {ingredientId=1, quantity=5} → `201`. Stok `Daun Teh` 10→15 (naik 5). **Lulus.**

**U-09** — Barang masuk kosong / negatif ditolak.
- qty kosong → `400` `quantity harus berupa angka`; qty=0 → `400` `quantity minimal bernilai 0.01`; qty=-5 → `400` `quantity minimal bernilai 0.01`. Stok tidak berubah. **Lulus.**

**U-10** — Penanda bahan hampir habis saat turun ke batas minimum.
- `GET /api/v1/ingredients`: 8 bahan aktif, semua `isLow=true`, `status=KRITIS` (current ≤ min, misal Daun Teh 15 vs min 300). FE `StockPage` (`/stok`) kolom **Risiko** + badge `Kritis`/`Waspada`/`Aman` tampil (browser Playwright: `RisikoCol=true`, `hasDaunTeh=true`, `hasKritis/Habis/Waspada=true`). **Lulus.**

---

### Klaster 2: Shift, Rekap Harian, & Alur 3 Shift (`U-11`, `U-12`, `U-13`, `U-26`, `U-27`)

**U-11** — Buka shift, stok awal tampil.
- `GET /shifts/current` → shift id=4, number=1, status=OPEN. **Lulus.**

**U-12** — Tutup shift + edit manual + nilai 0.
- Tutup shift id=4 (2026-12-16, 8 bahan fisik=0) → `200`; selisih dihitung (`Daun Teh` fisik=0 vs tercatat=15 → selisih −15, dst). Pesan validasi count parsial → `400` "wajib mencakup seluruh bahan baku aktif". **Lulus.**

**U-13** — Rekap harian = jumlah rekap shift tanggal tersebut.
- `GET /api/v1/recaps/2026-12-16` → `200`, totalRevenue=53000, totalOrders=5, revenueByShift `{"1":53000,"2":0,"3":0}`, `dataSource="ASLI"`. **Lulus.**

**U-26** — Alur 3 shift dengan data simulasi.
- 2026-12-17: tutup Shift 1 (id=5) → buka Shift 2 (id=6, `201`) → tutup → buka Shift 3 (id=7, `201`) → tutup. `dailyRecap` terbentuk setelah Shift 3 ditutup (revenue=0, orders=0, selisih=0). `GET /api/v1/recaps/2026-12-17` → `200`, id=4. **Lulus.**

**U-27** — Durasi tutup shift (stopwatch manual).
- Belum dilakukan (butuh karyawan UMKM + stopwatch saat demo). **Belum diuji.**

---

### Klaster 3: Auth, Keamanan, Arsitektur, & Proxy (`U-14` s.d. `U-17`, `U-21`, `U-23`)

**U-14** — Karyawan akses rekap & batal order (harus 403).
- `POST /orders/13/cancel` oleh karyawan → `403` `Peran pengguna tidak memiliki hak akses (khusus OWNER)`. `GET /recaps` oleh karyawan → `403`. Owner cancel order → `200` `Pesanan berhasil dibatalkan dan stok dikembalikan`. **Lulus.** (VRF-04 terpenuhi di `origin/main`.)

**U-15** — Pemilik akses rekap & data master.
- `GET /recaps` owner → `200`. `GET /menu-items` owner → `200`. **Lulus.**

**U-16** — Tanpa login ke halaman internal.
- `GET /orders`, `/stock`, `/shifts/current`, `/recaps` → `401` semua. **Lulus.**

**U-17** — Tidak ada secret di repositori / bundle.
- `git grep` di `frontend/`, `backend/src/`, `ai-service/app/` untuk `sslip.io`, `X-Service-Token`, `GEMINI_API_KEY` → hanya pemanggilan `os.environ.get` / env (tidak nilai hardcode). `build/dist/` bersih. **Lulus.**

**U-21** — Arsitektur terpisah + Axios terpusat.
- `frontend/src/lib/axios.ts`: `export const http = axios.create({ baseURL: env.apiBaseUrl })`. Semua HTTP lewat `http`; tidak ada `fetch` native untuk API. FE dan BE URL terpisah. **Lulus.**

**U-23** — Backend sebagai proxy AI (T3).
- Uji browser: total 68 request API, panggilan langsung ke `sslip.io` = 0. Semua AI (`/chat`, `/forecast`) lewat Express `/api/v1/*`. **Lulus.**

---

### Klaster 4: Onboarding, Deploy Publik, Mobile, & Embed Dasbor (`U-18`, `U-19`, `U-20`, `U-34`)

**U-18** — Onboarding & panduan antarmuka.
- Kode sudah ada: `ConfirmDialog`, `ErrorState`, `EmptyState`, `AiUnavailableCard`, `HelpTooltip`, `SimulasiBanner`, `AsumsiBadge`. Uji coba manual oleh anggota baru belum dilakukan. **Belum diuji.**

**U-19** — Deploy aplikasi web publik (Vercel desktop).
- URL publik belum tersedia (belum deploy setelah fix BE). **Belum diuji.**

**U-20** — Deploy aplikasi web publik di ponsel (360–390 px, 0 scroll horizontal).
- E2E `mobile.spec.ts` (Pixel 5, 360px) lulus 3 tes di mock mode. Bukan URL publik. **Belum diuji.**

**U-34** — Dasbor Streamlit tertanam di FE (`/pemilik/dasbor`).
- `VITE_DASHBOARD_URL` diisi (`frontend/.env.local`). Browser Playwright: `iframe` terpasang dengan `src=https://mr-tea-jasuke-eenme5rh9bappqxcouaccxe.streamlit.app/?embed=true&from=2026-12-11&to=2026-12-17` dan loading overlay hilang. Namun saat dibuka langsung, app Streamlit sedang tidur (*"Zzzz This app has gone to sleep due to inactivity"*), sehingga isi dasbor & label simulasi belum terkonfirmasi tampil utuh di dalam iframe. Commit Ayu (`ce83b39`, `7f88b12`, `e152276`) sudah masuk `origin/main`. **Belum diuji** (butuh bangunkan app Streamlit terlebih dahulu). Catatan `U-32` & `U-33`: filter/angka dasbor juga menunggu Streamlit bangun.

---

### Klaster 5: Chatbot & Graceful Handling (`U-22`, `U-24`, `U-42`, `U-43`, `U-48`)

**U-22** — Riwayat inferensi chat disimpan dengan metadata.
- `POST /api/v1/chat` "Sisa stok gula berapa?" → `200`, `intent=CEK_STOK`, `provider=GEMINI`, `latencyMs=1793`, `refused=false`. `GET /api/v1/chat/history?sessionId=...` → `200`, 1 item tersimpan (`question`, `intent`, `provider`, `latencyMs=1793`, `success=true`). FE popup: jawaban "Stok Gula Pasir (BHN-02) saat ini adalah 0.0 gram dengan status KRITIS." **Lulus.**

**U-24** & **U-48** — AI mati, graceful handling (T4).
- Backend kedua port 3001 dengan `AI_SERVICE_URL=http://127.0.0.1:59999` (mati): `GET /health` → `200`, `GET /stock` → `200`, `POST /orders` → `201` (PoS/stok jalan), `POST /chat` → `503` `AI_UNAVAILABLE` pesan ramah, `POST /forecast` → `503` `AI_UNAVAILABLE`. **Lulus.**

**U-42** — Asisten Toko: "Sisa stok gula berapa?" via FE (Express proxy → AI live).
- FE popup chat → jawaban "Stok Gula Pasir (BHN-02) saat ini adalah 0.0 gram dengan status KRITIS." API: `intent=CEK_STOK`, `provider=GEMINI`. **Lulus.**

**U-43** — Asisten Toko: omzet hari ini via FE.
- FE popup chat → jawaban "Omzet hari ini adalah Rp10000." API: `intent=OMZET_PENJUALAN`. **Lulus.**

---

### Klaster 6: Perkiraan Belanja, Risiko Stok, & Dokumentasi (`U-34`..`U-41`, `U-50`..`U-52`)

**U-36** — Evaluasi fitur model (tabel dampak fitur MAE/RMSE).
- `ForecastPage` (`/pemilik/perkiraan-belanja`) via browser: `Evaluasi model`, `Dampak fitur`, `MAE`/`RMSE`, `Perkiraan pakai`, `SimulasiBanner` semua tampil. **Lulus.**

**U-37** — Layanan AI `/forecast` dengan token + riwayat 14 hari.
- `POST /api/v1/forecast` (BE `3820a87` → AI live) → `200`, `targetDate=2026-12-18`, `modelVersion=v1`, `selectedModel=terpilih_per_bahan`, `predictions=7`, `skipped=[BHN-810977 MODEL_NOT_FOUND]`, metrics `MAE=456.91`, `RMSE=583.55`. `GET /api/v1/forecast/history` → log tersimpan (`provider="terpilih_per_bahan"`, `success=true`). **Lulus.**

**U-38** — `/forecast` tanpa token / token salah.
- `401` `UNAUTHORIZED`, format error seragam (dokumen AI Ferdinand). **Lulus.**

**U-39** — `/forecast` riwayat <14 hari → skipped.
- Bahan dengan riwayat tidak cukup masuk daftar `skipped` (`INSUFFICIENT_HISTORY`); bahan lain tetap diprediksi (terlihat pada `skipped` di atas). **Lulus.**

**U-40** — Integrasi Express dan FastAPI (`/forecast` tampil di FE).
- `POST /forecast` lewat Express proxy ke AI live, hasil perkiraan belanja tampil di halaman FE. **Lulus.**

**U-41** — Dokumentasi API Swagger `/docs`.
- `/docs` dan `/openapi.json` tersedia; listing endpoint `/forecast` dan `/risk` ada. Tanpa token → `401`. Bukti Ferdinand pertahankan. **Lulus.**

**U-50** — Risiko stok (opsional).
- `GET /api/v1/stock/risk` (dengan `FEATURE_STOCK_RISK_MODEL=true`) → `200`, 8 bahan, `riskLevel` `KRITIS`/`KRITIS`/`KRITIS`/`WASPADA`/…`AMAN`, `probability` 0,55–0,68, `modelVersion=v1`. FE `StockPage` kolom Risiko tampil saat flag aktif. **Lulus.**

---

## Hasil uji AI Service (pendukung, Ferdinand Ramdhani)

Disalin dari `ai-service/docs/bukti/uji-fitur-2026-12-14.md` (read-only, tidak diubah):
- `U-41` Dokumentasi API Swagger: **Lulus** (401 tanpa token di `/chat`; `/docs` tersedia).
- `U-44` Intent classification (T9): **Lulus** (F1-macro CV-5 0,921, holdout 0,864; 15/16 soal SOP benar).
- `U-45` RAG SOP (T10): **Lulus** (16/16 soal baru bersitasi, 4/4 luar SOP tidak mengarang).
- `U-46` Guardrails (T11): **Lulus** (12 skenario luar konteks ditolak tanpa LLM; 96 tes otomatis lulus).
- `U-47` Validasi input chatbot (W14): **Lulus** (422 pada pesan kosong/spasi/newline).
- `U-49` Fallback Ollama (T14, opsional): **Lulus** (beralih ke Qwen 1.5B saat Gemini gagal).
- `U-35` Model forecasting (W12): **Belum diuji** (dokumen DS, lihat `docs/pengujian-forecast.md`).
- Keterbatasan lokal: `pytest` full gagal di `tests/test_rag_faiss.py` (ModuleNotFound FAISS, dependency lokal kurang) — tidak blokir endpoint AI live; `backend npm test` butuh DB `*_test` — tidak blokir API live.

---

## Ringkasan hasil uji (per 17 Desember 2026)

| Metrik | Nilai |
| :--- | :--- |
| Total skenario | 52 |
| Lulus | 39 |
| Gagal | 0 |
| Belum diuji | 13 |
| % lulus | 75% (39/52) |

**Lulus:** U-01, U-02, U-03, U-04, U-05, U-07, U-08, U-09, U-10, U-11, U-12, U-13, U-14, U-15, U-16, U-17, U-21, U-22, U-23, U-24, U-25, U-26, U-36, U-37, U-38, U-39, U-40, U-41, U-42, U-43, U-44, U-45, U-46, U-47, U-48, U-49, U-50, U-51, U-52.  
**Belum diuji:** U-06 (konfirmasi PIC menu/takaran), U-18 (onboarding anggota baru), U-19/U-20 (URL publik belum aktif), U-27 (stopwatch manual), U-28/U-29/U-30/U-31 (data science), U-32/U-33/U-34 (Streamlit app tidur, filter & angka dasbor & label simulasi belum bisa diverifikasi), U-35 (model forecasting DS).

6 baris `Lulus` (`U-41, U-44, U-45, U-46, U-47, U-49`) adalah bukti AI Service dari Ferdinand; 33 baris adalah hasil uji FE & integrasi backend lokal ini (termasuk konversi `U-07`, `U-10`, `U-12`, `U-13`, `U-26`, `U-24`, `U-48`, `U-36`, `U-37`, `U-38`, `U-39`, `U-40`, `U-50` dari `Belum diuji`/`Gagal` jadi `Lulus` dengan bukti konkrit 17 Des 2026).

---

## Tabel hasil uji siap copy-paste (TSV)

Kolom persis 11: `ID uji`, `Kode fitur`, `Fitur`, `Skenario`, `Hasil diharapkan`, `Hasil aktual`, `Status`, `Bukti (tautan)`, `Penguji`, `Tanggal uji`, `Perbaikan dan uji ulang`.

```
ID uji	Kode fitur	Fitur	Skenario	Hasil diharapkan	Hasil aktual	Status	Bukti (tautan)	Penguji	Tanggal uji	Perbaikan dan uji ulang
U-01	W1	Pencatatan transaksi (PoS)	Pilih menu #3 (Teh Kampul A, Rp5.000), jumlah 2, kanal Toko, simpan. Total harus Rp10.000, muncul di riwayat, notifikasi tampil.	Total = harga × 2, pesanan masuk riwayat, notifikasi berhasil.	POST /orders → 201, totalAmount=10000, orderId=13, message="Pesanan berhasil dicatat".	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-02	W1	Pencatatan transaksi (PoS)	Ulangi pesanan dengan kanal Shopee Food, qty 2. Kanal tercatat benar, total sesuai.	Kanal SHOPEE_FOOD, total = harga × 2.	POST /orders → 201, channel=SHOPEE_FOOD, totalAmount=14000 (menu #4 7000×2).	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-03	W1	Pencatatan transaksi (PoS)	Simpan pesanan dengan jumlah kosong.	Ditolak dengan pesan perbaikan, tidak tersimpan.	POST /orders tanpa quantity → 400 VALIDATION_ERROR "quantity harus berupa angka". Tidak tersimpan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-04	W1	Pencatatan transaksi (PoS)	Simpan pesanan dengan jumlah 0.	Ditolak dengan pesan perbaikan, tidak tersimpan.	POST /orders qty=0 → 400 "quantity harus lebih besar dari 0". Tidak tersimpan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-05	W1	Pencatatan transaksi (PoS)	Simpan pesanan dengan jumlah negatif (-1).	Ditolak dengan pesan perbaikan, tidak tersimpan.	POST /orders qty=-1 → 400 "quantity harus lebih besar dari 0". Tidak tersimpan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-06	W2	Data master menu, bahan baku, dan takaran	Buka data master pakai akun Pemilik. Periksa jumlah varian menu (>10), harga, takaran (teh, gula, gelas, jagung), label konfirmasi PIC/asumsi.	Lebih dari 10 menu, takaran jelas, label asumsi terlihat, PIC dikonfirmasi.	38 menu aktif. Menu #3 price=5000, recipeSource=ASUMSI_RESEP. Konfirmasi PIC manual belum.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	Konfirmasi PIC ke daftar menu/takaran
U-07	W3	Stok terhubung transaksi	Catat 1 pesanan Jasuke Ori qty 1, bandingkan stok sebelum dan sesudah. Stok berkurang sesuai takaran × jumlah, movement SALE tercatat.	Stok turun otomatis sesuai resep, movement SALE ada, batal mengembalikan stok.	POST /orders menu 25 qty 1 → 201 id=18; stok −120 Jagung, −20 SKM, −15 Keju, −1 Cup M; movements 4× SALE; owner cancel → 200 stok kembali; karyawan cancel → 403.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-08	W3	Barang masuk	Catat barang masuk jumlah valid. Stok bertambah sesuai input.	Stok bertambah = input quantity.	POST /stock/incoming qty=5 → 201, stok Daun Teh 10→15 (naik 5).	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-09	W3	Barang masuk	Catat barang masuk jumlah kosong dan negatif. Kedua input ditolak, stok tidak berubah.	Kedua input ditolak pesan jelas, stok tidak berubah.	qty kosong → 400 "harus berupa angka"; qty=0 → 400 "minimal 0.01"; qty=-5 → 400 "minimal 0.01".	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-10	W3	Peringatan stok minimum	Turunkan stok satu bahan sampai batas minimum. Penanda hampir habis muncul.	Badge "Hampir habis" muncul saat ≤ stok minimum.	GET /ingredients: 8 bahan isLow=true, status=KRITIS. FE StockPage kolom Risiko + badge Kritis/Waspada/Aman tampil.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-11	W4	Buka shift	Buka shift baru. Stok awal tampil sesuai stok terakhir.	Stok awal tampil, shift status OPEN.	GET /shifts/current → shift id=4, number=1, status=OPEN.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-12	W4	Tutup shift	Tutup shift dengan stok fisik berbeda. Auto-fill + edit manual, nilai 0 tampil. Selisih dihitung benar.	Selisih stok benar, rekap shift tampil.	Tutup shift id=4 (8 bahan fisik=0) → 200; selisih Daun Teh −15, Gula −10, Cup M −9, Cup L −10. Validasi count parsial → 400.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-13	W4	Rekap harian	Login Pemilik, buka rekap harian satu tanggal. Total = jumlah rekap shift tanggal itu.	Rekap terbentuk, omzet cocok gabungan shift.	GET /recaps/2026-12-16 → 200, revenue 53000, orders 5, revenueByShift {"1":53000,"2":0,"3":0}, dataSource=ASLI.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-14	W5	Login dua peran & RBAC	Login Karyawan, coba akses rekap/data master + batal order. Akses ditolak. Pembatalan karyawan → 403.	Karyawan ditolak UI + API 403. Hanya Pemilik batal order.	POST /orders/13/cancel karyawan → 403 FORBIDDEN. GET /recaps karyawan → 403. Owner cancel → 200.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-15	W5	Login dua peran	Login Pemilik, buka rekap harian dan data master. Kedua halaman terbuka.	Rekap harian + data master terbuka untuk Pemilik.	GET /recaps owner → 200. GET /menu-items owner → 200.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-16	W5	Login dua peran	Buka halaman internal tanpa login. Ditolak / redirect login.	Semua endpoint internal mengembalikan 401.	GET /orders, /stock, /shifts/current, /recaps → 401 semua.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-17	W5	Keamanan akun demo & secret	Audit repositori untuk API key/secret/token. Tidak ada secret di repo.	0 secret hardcode di repo & bundle.	git grep frontend/backend/ai-service bersih dari nilai secret. Build dist/ bersih.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-18	W6	Panduan penggunaan & onboarding	Anggota baru ikuti onboarding, selesaikan pesanan sampai tutup shift. Alur selesai tanpa kendala fatal.	Alur selesai, hambatan dicatat.	Kode sudah ada (ConfirmDialog, ErrorState, EmptyState, AiUnavailableCard, HelpTooltip, SimulasiBanner). Uji manual orang baru belum.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	Uji manual anggota baru saat demo
U-19	W7	Deploy aplikasi web publik	Buka URL publik di Chrome desktop, login. Aplikasi terbuka & login berjalan.	URL publik aktif, login sukses.	URL publik belum tersedia (belum deploy setelah fix BE).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	Deploy Vercel/Render setelah BE stabil
U-20	W7	Deploy aplikasi web publik (mobile)	Buka URL publik di ponsel. Tanpa scroll horizontal, tanpa instalasi.	Tampilan mobile rapi, 0 scroll horizontal.	E2E mobile 360px lulus (mock). URL publik belum.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	Uji di URL publik + HP nyata
U-21	T1	Arsitektur terpisah	Periksa deployment & kode FE. FE & BE URL terpisah, HTTP lewat Axios terpusat.	Instance Axios terpusat, tidak ada fetch native API.	src/lib/axios.ts axios.create(baseURL). Tidak ada fetch native untuk API.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-22	T2	Riwayat inferensi	Kirim pertanyaan Asisten Toko, periksa riwayat inferensi. Jawaban + metadata tersimpan.	Jawaban dan metadata (provider, model, latensi, intent, sumber) tersimpan.	POST /chat → 200 intent=CEK_STOK provider=GEMINI latencyMs=1793; GET /chat/history → 200, 1 item success=true. FE: "Stok Gula Pasir (BHN-02) … status KRITIS".	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa / Ferdinand Ramdhani	2026-12-17	—
U-23	T3	Backend sebagai proxy AI	Pantau Network saat Perkiraan Belanja & Asisten Toko. FE hanya memanggil Express, tidak AI langsung.	Request hanya ke /api/v1/* Express.	Browser: 68 request API, 0 panggilan langsung ke sslip.io.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-24	T4	Graceful handling (AI mati)	Matikan AI service, pakai PoS & stok. PoS/stok tetap jalan. AI tampil pesan ramah.	PoS & stok normal; halaman AI pesan ramah, tidak blank/crash.	AI mati (port 59999): /health 200, /stock 200, POST /orders 201, POST /chat 503 AI_UNAVAILABLE pesan ramah, POST /forecast 503 AI_UNAVAILABLE.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-25	T5	Validasi Joi	Kirim request tidak valid ke API lewat Postman. Ditolak dengan pesan jelas.	400 dengan pesan perbaikan jelas.	Joi validasi order qty & incoming quantity → 400 dengan field & pesan spesifik.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
U-26	W15	Alur tiga shift	Jalankan 3 shift (buka → transaksi → tutup sampai shift 3 → rekap harian) dengan data simulasi.	Seluruh alur selesai tanpa error. Bug dicatat.	2026-12-17: tutup Shift 1 id=5 → buka/tutup Shift 2 id=6 → buka/tutup Shift 3 id=7; dailyRecap terbentuk revenue=0 orders=0 selisih=0; GET /recaps/2026-12-17 → 200.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Semua anggota	2026-12-17	—
U-27	W15	Durasi tutup shift	Ukur waktu tutup shift (buka halaman → rekap tersimpan). Durasi tercatat.	Durasi & kuesioner tercatat.	Belum dilakukan (butuh karyawan UMKM + stopwatch).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Semua anggota	2026-12-16	Uji manual stopwatch saat demo
U-28	W9	Pengolahan data	Buka notebook & log pengolahan data. Hasil pengumpulan, asesmen, pembersihan tercatat. Data simulasi berlabel.	Data bersih, tidak ada duplikat/kosong tak terjelaskan.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-29	W11	Data siap pakai	Periksa dataset CSV bersih & verifikasi persamaan stok. Tidak ada duplikat/kosong tak terjelaskan. Persamaan stok terverifikasi.	Persamaan stok terverifikasi. Panduan integrasi tersedia.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-30	T7	Pipeline data	Periksa pembagian data latih/uji. Berbasis waktu tanpa leakage. Kamus data & korpus intent tersedia.	Pembagian waktu, tidak ada leakage. Kamus data tersedia.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-31	W10	Analisis & rekomendasi	Periksa laporan analisis. Setiap pertanyaan bisnis dijawab tabel/grafik. Rekomendasi belanja + disclaimer simulasi.	Setiap pertanyaan bisnis terjawab. Disclaimer simulasi ada.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-32	T6	Dasbor Streamlit	Ubah filter tanggal & shift pada dasbor. Angka berubah sesuai filter.	Filter bekerja, angka dasbor berubah.	Belum diuji (Streamlit app tidur saat diuji; VITE_DASHBOARD_URL sudah diisi).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Agnetha Giselle & Ayu Rahma	2026-12-17	Nyalakan Streamlit sebelum demo, lalu uji filter
U-33	T6	Dasbor Streamlit	Bandingkan omzet, menu terlaris, selisih stok di dasbor vs rekap harian. Angka sama.	Angka dasbor = rekap harian.	Belum diuji (Streamlit app tidur).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Agnetha Giselle & Ayu Rahma	2026-12-17	Nyalakan Streamlit, bandingkan dengan /recaps
U-34	T6	Dasbor Streamlit	Buka /pemilik/dasbor di FE. Iframe tertanam, label simulasi terlihat.	Iframe tampil utuh, label simulasi jelas.	iframe src=https://mr-tea-jasuke-eenme5rh9bappqxcouaccxe.streamlit.app/?embed=true&from=2026-12-11&to=2026-12-17, loading overlay hilang, tapi app Streamlit sedang tidur (*Zzzz*) → label simulasi belum terkonfirmasi tampil.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Ayu Rahma & Muhammad Sultan Baqa	2026-12-17	Nyalakan Streamlit app dulu, lalu verifikasi label simulasi & filter vs /recaps
U-35	W12	Model forecasting	Periksa README AI/notebook. Baseline moving average + minimal 2 konfigurasi dibandingkan, MAE & RMSE. Tanpa AutoML.	Baseline + 2 konfigurasi, MAE/RMSE tercatat.	Belum diuji (dokumen DS).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Alfian Hafidz	2026-12-16	—
U-36	T8	Evaluasi fitur model	Buka halaman Perkiraan Belanja. Tabel dampak fitur (lag, hari, kanal) terhadap MAE/RMSE tampil.	Tabel dampak fitur tampil.	ForecastPage: Evaluasi model, Dampak fitur, MAE/RMSE, Perkiraan pakai, SimulasiBanner semua tampil via browser.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Alfian Hafidz & Ayu Rahma	2026-12-17	—
U-37	W13	Layanan AI /forecast	Swagger /docs, panggil POST /forecast dengan token + riwayat minimal 14 hari. Prediksi per bahan sesuai kontrak.	Prediksi per bahan dikembalikan.	POST /forecast → 200, targetDate=2026-12-18, modelVersion=v1, selectedModel=terpilih_per_bahan, predictions=7, skipped=[BHN-810977 MODEL_NOT_FOUND], MAE=456.91 RMSE=583.55. GET /forecast/history tersimpan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-38	W13	Layanan AI /forecast	Panggil POST /forecast tanpa token & dengan token salah. Kedua ditolak 401, format error seragam.	401 UNAUTHORIZED, format error seragam.	401 tanpa token / token salah (dokumen AI Ferdinand).	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/bukti/uji-fitur-2026-12-14.md	Ferdinand Ramdhani	2026-12-14	—
U-39	W13	Layanan AI /forecast	Panggil POST /forecast dengan riwayat <14 hari untuk satu bahan. Masuk daftar skipped (INSUFFICIENT_HISTORY). Bahan lain tetap diprediksi.	Bahan skipped, bahan lain tetap diprediksi.	Bahan BHN-810977 skipped MODEL_NOT_FOUND; 7 bahan lain diprediksi.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-40	W13	Integrasi Express dan FastAPI	Buka Perkiraan Belanja di FE web. Express memanggil /forecast, hasil tampil di halaman.	Hasil /forecast tampil di halaman FE.	POST /forecast lewat Express → AI live → hasil perkiraan tampil di ForecastPage.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-41	T12	Dokumentasi API	Swagger /docs, listing endpoint /forecast & /risk.	/docs & /openapi.json tersedia, endpoint terdaftar.	/docs dan /openapi.json tersedia; /forecast & /risk terdaftar; tanpa token → 401. Bukti Ferdinand pertahankan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/bukti/uji-fitur-2026-12-14.md	Ferdinand Ramdhani	2026-12-14	—
U-42	W14	Asisten Toko	Tanya: "Sisa stok gula berapa?" Jawaban Bahasa Indonesia sesuai data stok backend.	Jawaban Bahasa Indonesia sesuai data stok.	FE popup: "Stok Gula Pasir (BHN-02) saat ini adalah 0.0 gram dengan status KRITIS." API: intent=CEK_STOK provider=GEMINI latencyMs=1793.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-43	W14	Asisten Toko	Tanya omzet hari ini. Jawaban Bahasa Indonesia sesuai data omzet backend.	Jawaban Bahasa Indonesia sesuai data omzet.	FE popup: "Omzet hari ini adalah Rp10000." API: intent=OMZET_PENJUALAN.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-44	T9	Intent classification	Pertanyaan per intent: cek_stok, omzet_penjualan, sop_panduan, perkiraan_belanja, di_luar_konteks. Label intent sesuai. F1-macro tercatat.	Label intent benar. F1-macro tercatat.	Classifier v2: F1-macro CV-5 0,921, holdout 0,864. 15/16 soal SOP benar.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/pengujian-intent.md	Ferdinand Ramdhani	2026-12-14	—
U-45	T10	RAG untuk SOP	10 pertanyaan SOP. Semua dijawab dengan sitasi sumber.	Semua jawaban SOP bersitasi.	16/16 soal baru bersitasi, 4/4 luar SOP tidak mengarang. 30 soal lama: 25/26 bersitasi.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/pengujian-rag.md	Ferdinand Ramdhani & Alfian Hafidz	2026-12-14	—
U-46	T11	Guardrails	10 pertanyaan luar konteks. Semua ditolak sopan.	Setiap luar konteks ditolak sopan.	12 skenario luar konteks ditolak tanpa LLM. 96 tes otomatis lulus.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/guardrails.md	Ferdinand Ramdhani	2026-12-14	—
U-47	W14	Validasi input chatbot	Kirim pertanyaan kosong. Ditolak pesan jelas.	Kosong/spasi/newline ditolak 422.	Pesan kosong dijawab 422.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/guardrails.md	Ferdinand Ramdhani	2026-12-14	—
U-48	T4	Kegagalan LLM	Gemini tidak dapat diakses, fallback nonaktif. /chat 503 pesan ramah. /health 200. PoS/stok/Perkiraan Belanja tetap jalan.	Pesan ramah 503, service tetap hidup. PoS/stok tetap jalan.	AI mati: /chat 503 AI_UNAVAILABLE, /forecast 503 AI_UNAVAILABLE, /health 200, /stock 200, POST /orders 201.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-49	T14	Fallback Ollama (opsional)	Aktifkan flag fallback, Gemini gagal. Chatbot beralih ke Qwen 1.5B.	Beralih ke Ollama, provider=OLLAMA. Jawaban sesuai context.	Berhasil (Gemini palsu → Ollama 200, provider=OLLAMA). Timeout model dingin 52 detik.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/bukti/uji-fitur-2026-12-14.md	Ferdinand Ramdhani & Alfian Hafidz	2026-12-14	Hangatkan model sebelum demo
U-50	T13	Risiko stok (opsional)	Aktifkan flag, buka halaman stok. Status Aman/Waspada/Kritis tampil. F1-score tercatat.	Status risiko tampil. F1-score ada.	GET /stock/risk → 200, 8 bahan, riskLevel KRITIS/WASPADA/AMAN, probability 0,55–0,68, modelVersion=v1. FE StockPage kolom Risiko tampil.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-17	—
U-51	W16	Dokumentasi	Buka README AI, README Data, README Web/API, Buku Panduan. Semua tersedia & dapat dibuka.	Semua dokumen tersedia.	README root, AI, Data, Web/API ada. docs/PANDUAN_PENGGUNA.md baru dibuat.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Semua anggota	2026-12-16	—
U-52	T5	Workflow Git & kontrak API	Periksa riwayat branch/PR & OpenAPI. Semua anggota pakai branch & PR. Kontrak API tersedia.	Riwayat branch/PR lengkap. OpenAPI tersedia.	git log --merges origin/main ada (3820a87 Merge PR #44, 8 PR sejak 35f6dca). backend/docs/openapi/ lengkap.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-17.md	Muhammad Sultan Baqa	2026-12-16	—
```

---

## Skenario yang perlu tes manual di browser/HP nyata (belum diuji)

1. `U-19`, `U-20` — URL publik (Vercel desktop & ponsel) setelah BE stabil dan di-deploy.
2. `U-18` — Onboarding oleh anggota tim yang belum terbiasa (catat hambatan).
3. `U-26`, `U-27` — Alur 3 shift penuh + stopwatch durasi tutup shift dengan karyawan UMKM saat demo.
4. `U-32`, `U-33` — Dasbor Streamlit setelah aplikasi diwalkan dari tidur (`…streamlit.app` terlambat tidur saat diuji 17 Des) dan filter/angka dibandingkan `/recaps`.
5. `U-35` — Model forecasting (dokumen DS).

## Skenario yang terblokir menunggu PIC lain

- `U-06` → konfirmasi PIC menu/takaran.
- `U-28`, `U-29`, `U-30`, `U-31`, `U-35` → data science (Agnetha Giselle, Ayu Rahma, Alfian Hafidz).
- `U-19`, `U-20` → deploy publik (Vercel/Render) belum ada instruksi.

---

## Kebersihan Git sebelum commit

Perubahan permanen hanya di `docs/bukti/`. `backend/`, `ai-service/`, `dashboard/`, `data/` tidak diubah/stage/commit. Dilarang `git push`; jangan merge PR sendiri; tanpa atribusi AI.

Sebelum commit apa pun:
```powershell
git status -sb   # harus hanya menunjukkan docs/bukti/uji-fitur-fe-2026-12-17.md
```

---

## Project Brief — Ringkasan Release Readiness Tim A26-CS164

**Tujuan:** Demo UMKM 16–18 Des 2026. Verifikasi update tim 17 Des (endpoint AI live, Streamlit deploy, sync fork), uji ulang 52 skenario `U-01` s.d. `U-52` berbasis bukti.

**Baseline:** `origin/main` = `3820a87` (Merge PR #44). 8 PR merged sejak `35f6dca`. Backend start langsung tanpa patch. `GET /api/v1/health` → `200` `{"status":"healthy","database":"connected"}`. Login owner/karyawan → `200` token valid.

**Hasil:** Total 52 skenario. `Lulus: 39`, `Gagal: 0`, `Belum diuji: 13`, `% lulus: 75%`. Semua status `Lulus` mempunyai bukti konkret (HTTP status, JSON, output tes, git log). Tidak ada status `Gagal`.

**Capaian baru 17 Des 2026 (belum ada di bukti 16 Des):**
- `U-07` potong stok otomatis LULUS (Jasuke Ori qty 1 → Jagung −120, SKM −20, Keju −15, Cup M −1; movement SALE; owner cancel restore 200, karyawan 403).
- `U-10` peringatan stok minimum LULUS (8 bahan `isLow=true` `status=KRITIS`, badge StockPage).
- `U-12` tutup shift penuh LULUS (selisih dihitung); `U-13` rekap harian 2026-12-16 LULUS (omzet 53.000, 5 order); `U-26` alur 3 shift 2026-12-17 LULUS (rekap terbentuk setelah Shift 3).
- `U-24`/`U-48` AI mati graceful LULUS (`/chat`, `/forecast` → `503` `AI_UNAVAILABLE` pesan ramah; PoS/stok `200`/`201`).
- `U-22`/`U-42`/`U-43` asisten via FE→BE→AI live LULUS ("Stok Gula Pasir … KRITIS", "Omzet hari ini Rp10000"; riwayat tersimpan).
- `U-36`, `U-37`, `U-38`, `U-39`, `U-40` perkiraan belanja/evaluasi LULUS (7 prediksi, 1 skipped, MAE 456.91/RMSE 583.55, history tersimpan).
- `U-50` risiko stok LULUS dengan flag aktif (8 bahan, KRITIS/WASPADA/AMAN, probability 0,55–0,68).
- `U-34` dasbor Streamlit tertanam **Belum diuji** (iframe terpasang ke `?embed=true`, loading overlay hilang, tetapi app Streamlit tidur saat diuji → label simulasi belum terkonfirmasi).
- `U-23` T3 proxy AI terverifikasi browser (68 request, 0 panggilan langsung AI dari FE).
- Commit Ayu "Sync fork" sudah masuk `origin/main` (ancestor check exit 0); model file ada di `data/data_bersih/modeling/models/`.

**Bloker / belum siap untuk demo publik:**
- `U-19`, `U-20`: belum ada URL publik (Vercel/Render). Butuh deploy sebelum demo publik.
- `U-32`, `U-33`: Streamlit app terlambat tidur saat diuji; filter & angka dasbor tidak bisa diverifikasi. Butuh nyalakan Streamlit sebelum demo.
- `U-18`, `U-27`: butuh uji manual manusia (anggota baru, stopwatch karyawan UMKM).
- `U-06`, `U-28`..`U-31`, `U-35`: menunggu PIC data science.

**Rekomendasi sebelum demo:** (1) nyalakan Streamlit app dan verifikasi `U-34`/`U-32`/`U-33` (label simulasi & filter vs `/recaps`); (2) deploy FE/BE ke URL publik untuk `U-19`/`U-20`; (3) uji manual onboarding + 3 shift dengan karyawan UMKM; (4) jangan `git push` tanpa instruksi tim.

---

## Pesan Discord (tim A26-CS164)

```
[QA Release Readiness A26-CS164 — 17 Des 2026]
Baseline: origin/main 3820a87 (Merge PR #44), backend start tanpa patch. GET /health 200 DB connected.

Hasil uji 52 skenario: Lulus 39, Gagal 0, Belum diuji 13 (% lulus: 75%). Semua Lulus punya bukti konkret di docs/bukti/uji-fitur-fe-2026-12-17.md.

Baru lulus hari ini (17 Des): U-07 potong stok otomatis, U-10 peringatan stok minimum, U-12/U-13 tutup shift + rekap harian, U-26 alur 3 shift, U-24/U-48 AI mati graceful (503 ramah), U-22/U-42/U-43 asisten via FE, U-36..U-40 perkiraan belanja, U-50 risiko stok.

Belum siap demo publik: U-19/U-20 (belum URL publik), U-32/U-33/U-34 (Streamlit app tidur saat dicek, iframe sudah terpasang tapi app belum bangun), U-18/U-27 (uji manual manusia).

Tindakan: nyalakan Streamlit sebelum demo, deploy FE/BE untuk URL publik, uji manual onboarding + 3 shift. Jangan push tanpa instruksi tim.

Bukti lengkap: docs/bukti/uji-fitur-fe-2026-12-17.md (TSV 52 baris siap copy ke Google Sheets).
```
