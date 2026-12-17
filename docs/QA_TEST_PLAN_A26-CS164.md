# QA Release Readiness & Test Execution Report (Verified v2)
**Proyek:** Capstone Asah 2026 (Tim A26-CS164) - Aplikasi Operasional UMKM Mr. Tea & Jasuke  
**Versi Dokumen:** 2.0 (Pasca-Verifikasi Git `origin/main` + Uji Backend Lokal)  
**Commit Acuan:** `origin/main` (`2aa78fe`, termasuk Merge PR #36 `feat/fix-kontras-mode-terang`)  
**Tanggal:** 16 Desember 2026  
**Penyusun:** Muhammad Sultan Baqa (Frontend & QA)  
**Target Demo UMKM:** 16 - 18 Desember 2026 (PIC: Rona Pavita) | **Project Brief:** 20 Desember 2026  

---

## 1. Diagnosis `node src/server.js` (Backend Startup)

Hasil uji terkontrol pada `backend/src/server.js` (commit `2aa78fe` + patch sementara lokal):

- Kode `server.js` **bersih**: tidak ada `process.exit()` saat startup, tidak ada `server.unref()`, hanya handler `SIGINT` dan `SIGTERM` untuk shutdown rapi.
- Saat dijalankan, server mencetak `[SERVER] Berjalan di http://localhost:3000 (development)` dan **tetap hidup**.
- `GET /api/v1/health` merespons `200 OK` dengan database connected.
- `POST /api/v1/orders` merespons `201` (order berhasil dibuat).
- **Kesimpulan:** Server **tidak mati sendiri** setelah log muncul. Jika terminal kembali ke prompt segera, kemungkinan besar karena `Ctrl+C` atau penutupan terminal, bukan crash runtime.
- **Peringatan:** Hasil di atas dicapai dengan **patch sementara lokal** (belum di-commit): `dateOnly.js` dibuat, duplikat impor/fungsi dihapus, impor `prisma` dan repository ditambahkan, route batal order digabungkan. Pada `origin/main` asli, server **gagal start** karena `ERR_MODULE_NOT_FOUND` (`dateOnly.js` hilang).

---

## 2. Keputusan Kesiapan Rilis (Go / No-Go Decision)

**Verdict pada `origin/main` (`2aa78fe`): `NO-GO`**

| Modul | Status | Alasan Singkat |
| :--- | :--- | :--- |
| **Frontend** | Lulus lokal | Gate lokal lulus (typecheck, lint, 121 unit test, build, 24/24 E2E). Sudah merge ke `2aa78fe`. Audit secret/proxy bersih (`VRF-11: PASS`). Belum uji URL publik + `VITE_DASHBOARD_URL` belum diisi. |
| **Backend** | BLOKIR | 4 blocker S1 terkonfirmasi di `origin/main`: `dateOnly.js` hilang, duplikat impor/fungsi `stock.service.js`/`stock.controller.js`, kurang impor `prisma` & repository di 3 service, route batal order ganda tanpa guard `OWNER`. |
| **AI Service** | BLOKIR (W13) | Endpoint `POST /forecast` tidak ada di semua branch remote `ai-service/`. Hanya `/chat` dan `/health`. Pytest **96 passed** (terverifikasi lokal). |
| **Data & Dashboard** | GAP | Path nested `data/data_bersih/data_bersih/` mematahkan load model di `dashboard/app.py`. `VITE_DASHBOARD_URL` kosong. |

---

## 3. Git Verification Log (Terverifikasi pada `origin/main` `2aa78fe`)

| ID | Temuan Audit | PIC Resmi | Lokasi File | Status | Bukti Git & Tindak Lanjut |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `VRF-01` | File `dateOnly.js` hilang | Fitri Laily (BE) | `backend/src/validators/dateOnly.js` | **CONFIRMED (S1)** | `git ls-tree origin/main` kosong; 3 validator impornya. Wajib tambah file. |
| `VRF-02` | Duplikat impor & fungsi `getStockRisk` | Fitri Laily (BE) | `stock.service.js`, `stock.controller.js` | **CONFIRMED (S1)** | Impor ganda + 2 deklarasi `getStockRisk`. Hapus duplikat. |
| `VRF-03` | Kurang impor `prisma` & 5 repository | Fitri Laily (BE) | `order.service.js`, `chat.service.js`, `forecast.service.js` | **CONFIRMED (S1)** | `order.service.js` hanya 5 impor dasar; `chat` & `forecast` pakai `prisma` tanpa impor. |
| `VRF-04` | Route batal order ganda, bypass `OWNER` | Fitri Laily (BE) | `backend/src/routes/order.routes.js` | **CONFIRMED (S1)** | Route pertama `POST /:id/cancel` tanpa `requireRole(ROLES.OWNER)`. Hapus duplikat. |
| `VRF-05` | Kontrak `/stock/daily` OpenAPI vs runtime | Fitri Laily (BE) | `operations.yaml`, `stock.service.js` | **CONFIRMED (S2)** | OpenAPI: `date` opsional + objek; runtime: `date` wajib + array. Turun ke S2 (FE toleran di `2aa78fe`). |
| `VRF-06` | Endpoint wajib `/forecast` (W13) tidak ada | Alfian Hafidz (AE) | `ai-service/app/main.py` | **CONFIRMED (S1)** | Semua branch remote hanya `chat_router` + `/health`. Wajib pasang `/forecast`. |
| `VRF-07` | `buildChatContext()` tidak kirim `context.forecast` | Fitri Laily (BE), Ferdinand (AE) | `backend/src/services/chat.service.js` | **CONFIRMED (S2)** | `git show` tidak menemukan `forecast` di dalam `buildChatContext`. |
| `VRF-08` | Sinkronisasi kode bahan `BHN-01..15` | Agnetha & Ayu (DS), Alfian (AE) | `data/data_bersih/`, `dashboard/app.py`, `seed.js` | **PARSIAL (S2)** | `seed.js` BE sudah pakai `code: 'BHN-01'..`; pastikan `dashboard/app.py` (`id_bahan`) dan model `/forecast` memakai kode identik. |
| `VRF-09` | Path ganda `data_bersih/data_bersih/` | Ayu Rahma (DS) | `dashboard/app.py`, `README_DATA.md` | **CONFIRMED (S2)** | `MODEL_DIR = DATA_DIR / "models"` gagal menemukan artifact di folder nested. |
| `VRF-10` | `VITE_DASHBOARD_URL` kosong | Ayu (DS), Sultan (FE) | `frontend/.env.*` | **CONFIRMED (S2)** | Halaman `/dashboard` FE kosong menunggu URL Streamlit. |
| `VRF-11` | Audit kebocoran secret / direct AI di FE | Sultan (FE) | `frontend/src/*` | **PASS / CLEAN** | `git grep origin/main -- frontend/` kosong untuk `sslip.io`, `X-Service-Token`, `GEMINI_API_KEY`. FE memakai `/api/v1/chat` lewat Express. |

**Catatan Fitur Opsional (Cutoff 9 Des):** Endpoint `/risk` (T13) dan tuning Ollama (T14) berstatus tambahan opsional di Project Plan. Pertahankan `FEATURE_STOCK_RISK_MODEL=false`.

**Bukti Tambahan (Uji Lokal):**
- Backend lokal (dengan patch sementara): health `200`, order `201`, chat `200`.
- AI Service (`ai-service/`): `python -m pytest -q` → **96 passed, 1 warning (4.53s)**. Tujuh file uji chat/intent/guardrail/RAG lulus penuh.
- Frontend: typecheck, lint, 121 unit test, build, 24/24 E2E — lulus.

---

## 4. Sembilan Lapis Pengujian QA (Ruang Lingkup FE + QA)

1. **Smoke & Environment Health:** Warmup Render (BE/AI) dan Neon (DB) 5-10 menit sebelum demo (Render tidur setelah 15 menit, Neon suspend setelah 5 menit).
2. **E2E Happy Path:** Login Karyawan -> Buka Shift 1 -> PoS (Toko & Shopee Food) -> Barang Masuk -> Tutup Shift (auto-fill + edit manual) -> Shift 3 -> Login Pemilik -> Rekap Harian, Perkiraan Belanja, Dasbor, Chatbot.
3. **Negative, Boundary & Edge-Case:** Jumlah `0`, negatif, kosong, spasi, desimal, huruf di input angka, stok `0` pada form auto-fill, serta klik ganda cepat (*double submit*) di jaringan lambat.
4. **Security & RBAC:** Karyawan mengetik langsung `/master` dan `/rekap` di address bar, coba batal order via UI/API (`403`), cek tab Network/Sources pada build produksi Vercel, dan uji token JWT kedaluwarsa.
5. **Failure Resilience (Graceful T4):** Blokir `/forecast` dan `/chat` di DevTools; pastikan PoS dan Stok tetap berjalan normal sementara halaman AI menampilkan pesan ramah.
6. **UI/UX, Kontras & Mobile:** Audit Light Mode dan Dark Mode di semua halaman, modal, dropdown `<select>`, tabel, tooltip, dan toast; cek Chrome HP lebar 360-390 px tanpa scroll horizontal.
7. **Data Reconciliation:** Cocokkan total omzet riwayat PoS dengan rekap shift dan rekap harian; pastikan pembatalan order oleh pemilik mengembalikan stok bahan.
8. **Chatbot AI Quality & Guardrails:** Uji pertanyaan operasional, 10 pertanyaan SOP (cek sitasi sumber), 10 pertanyaan di luar konteks (cek penolakan sopan), input kosong, dan disable tombol saat loading.
9. **Usability & UAT UMKM:** Pengujian langsung bersama PIC Rona Pavita dan karyawan dengan stopwatch untuk mencatat durasi tutup shift serta pengisian kuesioner umpan balik.

---

## 5. Lembar Eksekusi Test Case (UAT & Pra-Demo)

| ID | Skenario Uji | Langkah Singkat | Pass Criteria | PIC | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `TC-01` | Pre-demo warmup (W7) | Akses health check BE & AI di URL publik 5-10 menit sebelum demo | `200 OK` setelah cold start (~1 menit) | Fitri, Alfian | `[ ]` |
| `TC-02` | Akses tanpa login (W5) | Incognito buka `/pos`, `/stok`, `/rekap`, `/master` | Redirect ke Login; API `401` | Fitri, Sultan | `[ ]` |
| `TC-03` | Karyawan akses URL terlarang (W5) | Login karyawan, ketik `/master` dan `/rekap` di address bar | Ditolak di UI dan API `403` | Fitri, Sultan | `[ ]` |
| `TC-04` | Batal order oleh karyawan (W5) | Karyawan kirim `POST /orders/:id/cancel` via UI/API | `403 Forbidden`; hanya Pemilik diizinkan | Fitri, Sultan | `[ ]` |
| `TC-05` | Audit secret & proxy produksi (T3, W5) | DevTools Network/Sources saat chat & forecast di URL Vercel | Request hanya ke Express `/api/v1/*`; 0 secret di bundle | Sultan | `[ ]` |
| `TC-06` | Transaksi PoS valid (W1) | Pilih 2 menu, jumlah `2`, kanal Toko & Shopee Food | Total = `harga x jumlah`, masuk riwayat, notifikasi tampil | Sultan, Fitri | `[ ]` |
| `TC-07` | Validasi input PoS negatif (W1) | Simpan dengan jumlah kosong, `0`, `-1` | Ditolak FE & BE (`400`); pesan perbaikan jelas | Sultan, Fitri | `[ ]` |
| `TC-08` | Proteksi double-submit (W1) | Klik Simpan 2 kali cepat pada throttling Slow 3G | Tombol terkunci setelah klik pertama; hanya 1 order tersimpan | Sultan | `[ ]` |
| `TC-09` | Stok otomatis & barang masuk (W3) | Cek potong stok pasca-order, catat barang masuk valid/invalid, turunkan ke batas min | Potong stok akurat, input invalid ditolak, badge hampir habis tampil | Sultan, Fitri | `[ ]` |
| `TC-10` | Tutup shift auto-fill & edit manual (W4) | Buka tutup shift, cek nilai `0`, koreksi 1 angka manual, simpan | `0` tampil sebagai `0`, selisih tepat, nilai final = koreksi user | Sultan, Fitri | `[ ]` |
| `TC-11` | Alur 3 shift & rekap harian (W4, W15) | Selesaikan shift 1-3, login Pemilik buka Rekap Harian | Rekap terbentuk; total omzet & selisih stok cocok gabungan 3 shift | Sultan, Fitri | `[ ]` |
| `TC-12` | Perkiraan belanja `/forecast` (W12, W13) | Login Pemilik, buka Perkiraan Belanja | Prediksi per `BHN-xx` + metrik MAE/RMSE tampil tanpa error | Alfian, Fitri, Sultan | `[ ]` |
| `TC-13` | Uji negatif AI mati (T4) | Blokir endpoint AI di DevTools, buka perkiraan & chat, buat order PoS | Halaman AI tampil pesan ramah; PoS & Stok tetap normal | Alfian, Fitri, Sultan | `[ ]` |
| `TC-14` | Chatbot operasional & RAG SOP (W14, T10) | Tanya sisa stok/omzet + 10 pertanyaan SOP | Jawaban Bahasa Indonesia relevan, SOP ada sitasi, masuk DB | Ferdinand, Alfian, Fitri | `[ ]` |
| `TC-15` | Chatbot guardrails & input kosong (T11) | 10 pertanyaan luar konteks + 1 input kosong/spasi | Luar konteks ditolak sopan, kosong tertahan, tombol terkunci saat loading | Ferdinand, Alfian, Fitri | `[ ]` |
| `TC-16` | Dasbor Streamlit embedded (T6) | Buka `/dashboard`, ubah filter tanggal/shift, cek label simulasi | Iframe tampil utuh, filter jalan, label data historis/simulasi jelas | Ayu, Agnetha, Sultan | `[ ]` |
| `TC-17` | Kontras Light & Dark Mode (W7) | Cek semua halaman, modal, tombol Asisten, dropdown, tabel, toast | Seluruh teks, ikon, dan opsi terbaca jelas di kedua mode | Sultan | `[ ]` |
| `TC-18` | Responsivitas Mobile (W7) | Buka URL Vercel di Chrome HP (360-390 px) di semua halaman | 0 scroll horizontal, tombol sentuh nyaman (>=44 px) | Sultan | `[ ]` |
| `TC-19` | UAT & stopwatch durasi tutup shift (W15) | PIC Rona Pavita & karyawan mencoba alur penuh | Selesai dibantu onboarding, durasi & kuesioner tercatat | Semua anggota | `[ ]` |

---

## 6. Kriteria Lolos Rilis (`GO`) & Rencana Mitigasi Demo

**Syarat `GO` Demo UMKM:**
1. Seluruh cacat S1 terverifikasi (`VRF-01`, `VRF-02`, `VRF-03`, `VRF-04`, `VRF-06`) tertutup di `main` dan ter-deploy ke Render.
2. `TC-01` s.d. `TC-11`, `TC-13`, `TC-14`, `TC-15`, `TC-17`, dan `TC-18` lulus pada URL publik.
3. Tiga README (Web/API, AI, Data) dan PDF Buku Panduan Pengguna rampung (target 17 Desember 2026).

**Rencana Cadangan Saat Demo:**
Jika `/forecast` atau embed Streamlit belum stabil menjelang sesi demo, matikan fitur sekunder melalui feature flag agar tidak menampilkan layar error di depan PIC. Fokuskan demonstrasi pada alur inti paling stabil (PoS, Potong Stok Otomatis, Tutup Shift Auto-Fill, Rekap Harian, dan Chatbot SOP) dengan laptop serta hotspot cadangan.

---

## 7. Pesan Koordinasi Siap Kirim per PIC

**Untuk Fitri Laily (Backend):**
Lai, verifikasi langsung di `origin/main` (`2aa78fe`) menemukan 4 blocker S1 yang bikin server gagal start: `validators/dateOnly.js` hilang, duplikat impor/fungsi di `stock.service.js` & `stock.controller.js`, kurang impor `prisma` & repository di `order`/`chat`/`forecast` service, dan route `POST /:id/cancel` ganda tanpa `requireRole(OWNER)`. Mohon perbaiki dan deploy ke Render. Patch lokal yang kupakai untuk tes sudah siap bisa dishare kalau dibutuhkan.

**Untuk Alfian Hafidz (AI /forecast):**
Mas Alfian, terkonfirmasi belum ada router `/forecast` di semua branch `ai-service/`. Mohon konfirmasi apakah `/forecast` di-deploy di URL Render terpisah atau mau dipasang ke `app/main.py` sekarang. Pytest AI Service sudah lulus 96/96. Untuk `/risk` (T13), biarkan `false` dulu sesuai cutoff Project Plan.

**Untuk Moh. Ferdinand (AI /chat):**
Mas Ferdi, `/chat` dan `/health` aktif, pytest lulus 96/96. Tinggal koordinasi sama Laily supaya `buildChatContext()` mengirim `context.forecast` ke AI biar pertanyaan perkiraan belanja lewat chatbot bisa terjawab.

**Untuk Agnetha & Ayu (Data & Dashboard):**
Netha & Ayu, path `data/data_bersih/data_bersih/` terkonfirmasi bertingkat ganda sehingga `dashboard/app.py` gagal menemukan `models/`. Mohon dirapikan path, samakan `id_bahan` dengan `BHN-01..15`, dan kirim URL deploy Streamlit buat diisi ke `VITE_DASHBOARD_URL` FE.

**Untuk Grup Gabungan:**
Teman-teman A26-CS164, status rilis saat ini `NO-GO` untuk demo 16-18 Des. BE punya 4 blocker S1, AI belum ada `/forecast`, dan Dashboard belum punya URL publik. FE sudah siap (merge ke main, lulus 24/24 E2E, audit proxy/secret bersih). Yuk sinkronisasi singkat hari ini.

---

## Catatan Lokal (Sudah Dilakukan)

Patch backend sementara di working tree lokal (belum di-commit): 8 file `backend/` dimodifikasi + `backend/src/validators/dateOnly.js` baru dibuat. Folder lokal **tidak identik** dengan `origin/main` karena patch ini. Sebelum commit / push apa pun di `backend/`, jalankan:

```powershell
git checkout -- backend/
Remove-Item -Force backend/src/validators/dateOnly.js -ErrorAction SilentlyContinue
```

Dokumen `docs/QA_TEST_PLAN_A26-CS164.md` sudah tersimpan dan siap dishare ke tim.
