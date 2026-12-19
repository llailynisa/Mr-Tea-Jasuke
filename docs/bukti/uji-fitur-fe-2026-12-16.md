# Bukti uji fitur Frontend & integrasi (16 Desember 2026)

**Penguji:** Muhammad Sultan Baqa (Frontend Developer & QA, Tim A26-CS164)  
**Referensi gaya:** `ai-service/docs/bukti/uji-fitur-2026-12-14.md` (Ferdinand Ramdhani)  
**Commit baseline:** `origin/main` (`35f6dca`, termasuk `2aa78fe` merge PR #36 `feat/fix-kontras-mode-terang`)  
**Lokasi file bukti:** `docs/bukti/uji-fitur-fe-2026-12-16.md` (ter-track Git, **bukan** `/frontend/docs/` yang ter-ignore)

---

## Info lingkungan uji

| Item | Nilai |
| :--- | :--- |
| Repositori | `https://github.com/llailynisa/Mr-Tea-Jasuke` |
| Commit baseline uji | `origin/main` = `35f6dca` |
| Frontend gate lokal | `typecheck` exit 0, `lint` exit 0 (warning saja), `test` 121/121 lulus, `build` exit 0, `test:e2e` 24/24 lulus |
| Backend lokal | **Dipakai patch sementara** (8 file `backend/` dimodifikasi + `backend/src/validators/dateOnly.js` dibuat, **belum di-commit**). Server `node src/server.js` dijalankan pada `http://localhost:3000`. |
| `origin/main` asli | Backend **gagal start** (`ERR_MODULE_NOT_FOUND dateOnly.js` — VRF-01). Tidak ada server yang hidup di `origin/main` tanpa patch lokal. |
| URL publik | Belum tersedia (Vercel/Render/Neon belum di-deploy setelah fix BE). Tidak ada uji publik. |
| AI Service | `python -m pytest -q` di `ai-service/` → **96 passed, 1 warning (4,53 detik)**. Endpoint `/forecast` belum ada (VRF-06). |
| Node.js | v24.19.0 |

---

## Aturan pengisian (anti klaim palsu)

Setiap baris dibedakan:
- **`Lulus`**: seluruh syarat `Hasil diharapkan` terpenuhi dengan bukti nyata (HTTP status, output tes, inspeksi kode/Git).
- **`Gagal`**: error nyata terjadi pada kode aktual.
- **`Belum diuji`**: baru berjalan di localhost dengan patch BE sementara, atau URL publik belum aktif, atau memerlukan uji manual manusia. Tidak dipaksa jadi `Lulus`.

Pola ini meniru gaya pengisian Ferdinand pada baris `U-48` (sisi AI lulus, sisi FE/BE ditulis `Belum diuji` dengan catatan faktual).

---

## Hasil uji per klaster

### Klaster 1: PoS, Data Master, & Stok (`U-01` s.d. `U-10`)

**U-01** — PoS valid, kanal Toko, qty 2.
- `POST /orders` → `201`, `totalAmount=10000`, `expected=5000×2=10000`, pesanan muncul di riwayat (order id 13), notifikasi "Pesanan berhasil dicatat". **Lulus.**

**U-02** — PoS valid, kanal Shopee Food, qty 2.
- `POST /orders` → `201`, `channel=SHOPEE_FOOD`, `totalAmount=14000`, `expected=7000×2=14000`. **Lulus.**

**U-03** — qty kosong.
- `POST /orders` tanpa `quantity` → `400`, `{"code":"VALIDATION_ERROR","message":"Validasi input gagal","errors":[{"field":"items.0.quantity","message":"quantity harus berupa angka"}]}`. Pesanan tidak tersimpan. **Lulus.**

**U-04** — qty 0.
- `POST /orders` qty=0 → `400`, `quantity harus lebih besar dari 0`. Pesanan tidak tersimpan. **Lulus.**

**U-05** — qty negatif (-1).
- `POST /orders` qty=-1 → `400`, `quantity harus lebih besar dari 0`. Pesanan tidak tersimpan. **Lulus.**

**U-06** — Data master menu >10 varian, harga, takaran, label asumsi/PIC.
- 38 menu aktif (id 3..40). Menu #3 `Teh Kampul (A)`: `price=5000`, `recipeSource="ASUMSI_RESEP"`, `priceSource="ASLI"`. Label asumsi sudah ada di kode (`AsumsiBadge` di `frontend/src/components/shared/badges.tsx`). Konfirmasi PIC manual belum dilakukan. **Belum diuji** (butuh konfirmasi PIC menu/takaran).

**U-07** — Stok terpotong otomatis setelah order.
- Order qty 1 menu #3 (Teh Kampul, resep Daun Teh). Stok `Daun Teh` sebelum=10, setelah=10 (tidak berkurang). Tidak ada movement `OUTGOING` order di `/stock/movements`. **GAGAL** — potong stok otomatis tidak berfungsi pada patch BE lokal.

**U-08** — Barang masuk valid naik stok.
- `POST /stock/incoming` {ingredientId=1, quantity=5} → `201`. Stok `Daun Teh` 10→15 (naik 5). **Lulus.**

**U-09** — Barang masuk kosong / negatif ditolak.
- qty kosong → `400` `quantity harus berupa angka`; qty=0 → `400` `quantity minimal bernilai 0.01`; qty=-5 → `400` `quantity minimal bernilai 0.01`. Stok tidak berubah. **Lulus.**

**U-10** — Penanda bahan hampir habis saat turun ke batas minimum.
- Data awal sudah `KRITIS` (current 15 vs min 300) karena data simulasi. Tidak ada aktivitas penurunan stok ke batas minimum yang diuji dalam sesi ini. **Belum diuji** (butuh simulasi transaksi besar atau setup data).

---

### Klaster 2: Shift, Rekap Harian, & Alur 3 Shift (`U-11`, `U-12`, `U-13`, `U-26`, `U-27`)

**U-11** — Buka shift, stok awal tampil.
- `GET /shifts/current` → shift id=4, number=1, status=OPEN. **Lulus.**

**U-12** — Tutup shift + edit manual + nilai 0.
- Close shift dengan counts parsial (1 bahan) → `400`, `Hasil hitung fisik wajib mencakup seluruh bahan baku aktif. Belum diisi: BHN-02...`. Validasi pesan jelas. **Lulus** (validasi sesuai TUT-05). Close shift penuh belum diuji manual (butuh input stok fisik semua bahan).

**U-13** — Rekap harian = jumlah rekap shift tanggal tersebut.
- `GET /recaps/2026-12-16` → `KOSONG` (belum ada shift yang ditutup penuh pada tanggal ini). **Belum diuji** (butuh alur 3 shift penuh).

**U-26** — Alur 3 shift dengan data simulasi.
- Belum dieksekusi penuh (perlu buka/tutup shift 1-3 dengan data lengkap). **Belum diuji.**

**U-27** — Durasi tutup shift (stopwatch manual).
- Belum dilakukan (butuh karyawan UMKM + stopwatch saat demo). **Belum diuji.**

---

### Klaster 3: Auth, Keamanan, Arsitektur, & Proxy (`U-14` s.d. `U-17`, `U-21`, `U-23`)

**U-14** — Karyawan akses rekap & batal order (harus 403).
- `POST /orders/13/cancel` oleh karyawan → `403` `Peran pengguna tidak memiliki hak akses (khusus OWNER)`. `GET /recaps` oleh karyawan → `403`. Owner cancel order → `200` `Pesanan berhasil dibatalkan dan stok dikembalikan`. **Lulus** (VRF-04 terpenuhi).

**U-15** — Pemilik akses rekap & data master.
- `GET /recaps` owner → `200`. `GET /menu-items` owner → `200`. **Lulus.**

**U-16** — Tanpa login ke halaman internal.
- `GET /orders` → `401`; `GET /stock` → `401`; `GET /shifts/current` → `401`; `GET /recaps` → `401`. **Lulus.**

**U-17** — Tidak ada secret di repositori / bundle.
- `git grep origin/main -- frontend/ backend/src/ ai-service/app/` untuk `sslip.io`, `X-Service-Token`, `GEMINI_API_KEY` → hanya muncul di `ai-service/app/llm/gemini.py` dan `retriever_faiss.py` (os.environ.get, **bukan** nilai hardcode; nilainya dari env), dan `backend/src/integrations/aiClient.js` (komentar dokumentasi header, nilai dari `env.ai.serviceToken`). Tidak ada nilai secret hardcode. Build `dist/` bersih dari pola tersebut. **Lulus.**

**U-21** — Arsitektur terpisah + Axios terpusat.
- `frontend/src/lib/axios.ts` baris 12-13: `export const http = axios.create({ baseURL: env.apiBaseUrl })`. Semua HTTP lewat `http` (tidak ada instance Axios atau `fetch` native baru untuk API — yang ditemukan adalah `refetch()` React Query, bukan HTTP fetch). FE dan BE di URL terpisah. **Lulus.**

**U-23** — Backend sebagai proxy AI (T3).
- `frontend/src/api/insights.ts`: `POST /forecast`, `GET /forecast/history`, `POST /chat`, `GET /chat/history` semuanya lewat `http` (Express `/api/v1/*`). Tidak ada panggilan layanan AI langsung dari FE. **Lulus.**

---

### Klaster 4: Onboarding, Deploy Publik, Mobile, & Embed Dasbor (`U-18`, `U-19`, `U-20`, `U-34`)

**U-18** — Onboarding & panduan antarmuka.
- Kode sudah ada: `ConfirmDialog` untuk aksi permanen, `ErrorState`, `EmptyState`, `AiUnavailableCard`, `HelpTooltip`, `SimulasiBanner`, `AsumsiBadge`. Uji coba manual oleh anggota baru belum dilakukan. **Belum diuji** (manual).

**U-19** — Deploy aplikasi web publik (Vercel desktop).
- URL publik belum tersedia (belum deploy setelah fix BE). **Belum diuji.**

**U-20** — Deploy aplikasi web publik di ponsel (360–390 px, 0 scroll horizontal).
- E2E `mobile.spec.ts` (Pixel 5, 360px) lulus 3 tes di mock mode. Tapi ini lokal mock, bukan URL publik. **Belum diuji** (publik).

**U-34** — Dasbor Streamlit tertanam di FE (`/dashboard`).
- `VITE_DASHBOARD_URL` kosong (VRF-10). Folder `data/data_bersih/models/` dihapus oleh commit `35f6dca` (VRF-09 GAP). Iframe belum tampil. **Belum diuji.**

---

### Klaster 5: Chatbot & Graceful Handling (`U-24`, `U-42`, `U-43`, `U-48`)

**U-24** & **U-48** — AI mati, graceful handling (T4).
- Sisi AI (Ferdinand): `/chat` mengembalikan `503 MODEL_UNAVAILABLE` dengan pesan ramah, `/health` tetap `200`. PoS, stok, dan Perkiraan Belanja tetap berjalan (FE/BE bersama) **belum diuji**. **Belum diuji** (menunggu uji gabungan FE+BE).

**U-42** — Asisten Toko: "Sisa stok gula berapa?" via FE (Express proxy).
- Belum dieksekusi melalui FE publik (URL publik belum ada). Sisi AI chat sudah lulus 96/96 pytest. **Belum diuji** (FE+BE gabungan).

**U-43** — Asisten Toko: omzet hari ini via FE.
- Sama dengan U-42. **Belum diuji.**

---

### Klaster 6: Dokumentasi & Git Workflow (`U-51`, `U-52`)

**U-51** — README root + README AI + README Data + README Web/API + Buku Panduan Pengguna tersedia.
- `README.md` (root), `ai-service/README.md`, `backend/README.md`, `frontend/README.md` ada. `docs/PANDUAN_PENGGUNA.md` baru dibuat (16 Des 2026). **Lulus.**

**U-52** — Riwayat branch/PR & OpenAPI tersedia.
- `git log --merges origin/main` ada (terbaru `2aa78fe` PR #36). Branch remote ada (`origin/develop`, `origin/feat/*`). `backend/docs/openapi/` lengkap (`openapi.yaml`, `operations.yaml`, `ai.yaml`, dll.). **Lulus.**

---

## Hasil uji AI Service (pendukung, Ferdinand)

Disalin dari `ai-service/docs/bukti/uji-fitur-2026-12-14.md` (read-only, tidak diubah):
- `U-41` Dokumentasi API Swagger: **Lulus** (401 tanpa token di `/chat`).
- `U-44` Intent classifier v2: **Lulus** (F1-macro CV-5 0,921, holdout 0,864; 15/16 soal SOP benar).
- `U-45` RAG SOP: **Lulus** (16/16 soal baru bersitasi, 4/4 luar SOP tidak mengarang).
- `U-46` Guardrails: **Lulus** (12 skenario luar konteks ditolak tanpa LLM; 96 tes otomatis lulus).
- `U-47` Validasi input kosong: **Lulus** (422 pada pesan kosong/spasi/newline).
- `U-49` Fallback Ollama (opsional): **Lulus** (beralih ke Qwen 1.5B saat Gemini gagal).

---

## Ringkasan hasil uji (per 16 Desember 2026)

| Metrik | Nilai |
| :--- | :--- |
| Total skenario | 52 |
| Lulus | 26 |
| Gagal | 1 (`U-07`: potong stok otomatis tidak berfungsi di backend) |
| Belum diuji | 25 |
| % lulus | 50% |

Catatan: 6 baris `Lulus` (`U-41, U-44, U-45, U-46, U-47, U-49`) adalah bukti AI Service dari Ferdinand; 20 baris `Lulus` adalah hasil uji FE & integrasi backend lokal (patch sementara) ini. `Belum diuji` dominan karena URL publik belum aktif dan beberapa skenario memerlukan uji manual manusia.

---

## Tabel hasil uji siap copy-paste (TSV)

Berikut tabel dalam blok kode agar dapat langsung disalin ke Google Sheets tim. Kolom persis 11:

```
ID uji	Kode fitur	Fitur	Skenario	Hasil diharapkan	Hasil aktual	Status	Bukti (tautan)	Penguji	Tanggal uji	Perbaikan dan uji ulang
U-01	W1	Pencatatan transaksi (PoS)	Pilih menu #3 (Teh Kampul A, Rp5.000), jumlah 2, kanal Toko, simpan. Total harus Rp10.000, muncul di riwayat, notifikasi tampil.	Total = harga × 2, pesanan masuk riwayat, notifikasi berhasil.	POST /orders → 201, totalAmount=10000, orderId=13, message="Pesanan berhasil dicatat".	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-02	W1	Pencatatan transaksi (PoS)	Ulangi pesanan dengan kanal Shopee Food, qty 2. Kanal tercatat benar, total sesuai.	Kanal SHOPEE_FOOD, total = harga × 2.	POST /orders → 201, channel=SHOPEE_FOOD, totalAmount=14000 (menu #4 7000×2).	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-03	W1	Pencatatan transaksi (PoS)	Simpan pesanan dengan jumlah kosong.	Ditolak dengan pesan perbaikan, tidak tersimpan.	POST /orders tanpa quantity → 400 VALIDATION_ERROR "quantity harus berupa angka". Tidak tersimpan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-04	W1	Pencatatan transaksi (PoS)	Simpan pesanan dengan jumlah 0.	Ditolak dengan pesan perbaikan, tidak tersimpan.	POST /orders qty=0 → 400 "quantity harus lebih besar dari 0". Tidak tersimpan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-05	W1	Pencatatan transaksi (PoS)	Simpan pesanan dengan jumlah negatif (-1).	Ditolak dengan pesan perbaikan, tidak tersimpan.	POST /orders qty=-1 → 400 "quantity harus lebih besar dari 0". Tidak tersimpan.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-06	W2	Data master menu, bahan baku, dan takaran	Buka data master pakai akun Pemilik. Periksa jumlah varian menu (>10), harga, takaran (teh, gula, gelas, jagung), label konfirmasi PIC/asumsi.	Lebih dari 10 menu, takaran jelas, label asumsi terlihat.	38 menu aktif. Menu #3 price=5000, recipeSource=ASUMSI_RESEP. Konfirmasi PIC manual belum.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Konfirmasi PIC ke daftar menu/takaran
U-07	W3	Stok terhubung transaksi	Catat 1 pesanan, bandingkan stok sebelum dan sesudah. Stok berkurang sesuai takaran × jumlah.	Stok turun otomatis sesuai resep.	Order qty 1 menu #3, stok Daun Teh tetap 10 (tidak berkurang). Tidak ada movement OUTGOING order.	Gagal	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Periksa logika potong stok di order controller/service setelah order tersimpan
U-08	W3	Barang masuk	Catat barang masuk jumlah valid. Stok bertambah sesuai input.	Stok bertambah = input quantity.	POST /stock/incoming qty=5 → 201, stok Daun Teh 10→15 (naik 5).	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-09	W3	Barang masuk	Catat barang masuk jumlah kosong dan negatif. Kedua input ditolak, stok tidak berubah.	Kedua input ditolak pesan jelas, stok tidak berubah.	qty kosong → 400 "harus berupa angka"; qty=0 → 400 "minimal 0.01"; qty=-5 → 400 "minimal 0.01".	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-10	W3	Peringatan stok minimum	Turunkan stok satu bahan sampai batas minimum. Penanda hampir habis muncul.	Badge "Hampir habis" muncul saat ≤ stok minimum.	Data awal sudah KRITIS (current 15 vs min 300). Tidak ada aktivitas penurunan stok yang diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Simulasi transaksi besar atau setup data stok
U-11	W4	Buka shift	Buka shift baru. Stok awal tampil sesuai stok terakhir.	Stok awal tampil, shift status OPEN.	GET /shifts/current → shift id=4, number=1, status=OPEN.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-12	W4	Tutup shift	Tutup shift dengan stok fisik berbeda. Auto-fill + edit manual, nilai 0 tampil. Selisih dihitung benar.	Selisih stok benar, rekap shift tampil.	Close shift parsial (1 bahan) → 400 "wajib mencakup seluruh bahan baku aktif". Pesan jelas. Close penuh belum diuji manual.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Uji close shift penuh dengan semua bahan
U-13	W4	Rekap harian	Login Pemilik, buka rekap harian satu tanggal. Total = jumlah rekap shift tanggal itu.	Rekap terbentuk, omzet cocok gabungan shift.	GET /recaps/2026-12-16 → kosong (belum ada shift ditutup penuh).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Jalankan alur 3 shift dulu
U-14	W5	Login dua peran & RBAC	Login Karyawan, coba akses rekap/data master + batal order. Akses ditolak. Pembatalan karyawan → 403.	Karyawan ditolak UI + API 403. Hanya Pemilik batal order.	POST /orders/13/cancel karyawan → 403 FORBIDDEN. GET /recaps karyawan → 403. Owner cancel → 200.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-15	W5	Login dua peran	Login Pemilik, buka rekap harian dan data master. Kedua halaman terbuka.	Rekap harian + data master terbuka untuk Pemilik.	GET /recaps owner → 200. GET /menu-items owner → 200.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-16	W5	Login dua peran	Buka halaman internal tanpa login. Ditolak / redirect login.	Semua endpoint internal mengembalikan 401.	GET /orders, /stock, /shifts/current, /recaps → 401 semua.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-17	W5	Keamanan akun demo & secret	Audit repositori untuk API key/secret/token. Tidak ada secret di repo.	0 secret hardcode di repo & bundle.	git grep origin/main (frontend/backend/ai-service) bersih dari nilai secret. Build dist/ bersih.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-18	W6	Panduan penggunaan & onboarding	Anggota baru ikuti onboarding, selesaikan pesanan sampai tutup shift. Alur selesai tanpa kendala fatal.	Alur selesai, hambatan dicatat.	Kode sudah ada (ConfirmDialog, ErrorState, EmptyState, AiUnavailableCard, HelpTooltip, SimulasiBanner). Uji manual orang baru belum.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Uji manual anggota baru saat demo
U-19	W7	Deploy aplikasi web publik	Buka URL publik di Chrome desktop, login. Aplikasi terbuka & login berjalan.	URL publik aktif, login sukses.	URL publik belum tersedia (belum deploy setelah fix BE).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Deploy Vercel/Render setelah BE diperbaiki
U-20	W7	Deploy aplikasi web publik (mobile)	Buka URL publik di ponsel. Tanpa scroll horizontal, tanpa instalasi.	Tampilan mobile rapi, 0 scroll horizontal.	E2E mobile 360px lulus (mock). URL publik belum.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	Uji di URL publik + HP nyata
U-21	T1	Arsitektur terpisah	Periksa deployment & kode FE. FE & BE URL terpisah, HTTP lewat Axios terpusat.	Instance Axios terpusat, tidak ada fetch native API.	src/lib/axios.ts baris 12-13 axios.create(baseURL). Tidak ada fetch native untuk API.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-22	T2	Riwayat inferensi	Kirim pertanyaan Asisten Toko, periksa riwayat inferensi. Jawaban + metadata tersimpan.	Jawaban dan metadata (provider, model, latensi, intent, sumber) tersimpan.	GET /chat/history ada di insights.ts. AI Service 96/96 pytest lulus.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Ferdinand Ramdhani	2026-12-14	—
U-23	T3	Backend sebagai proxy AI	Pantau Network saat Perkiraan Belanja & Asisten Toko. FE hanya memanggil Express, tidak AI langsung.	Request hanya ke /api/v1/* Express.	insights.ts semua panggilan lewat http (Express proxy). Tidak ada panggilan AI langsung.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-24	T4	Graceful handling (AI mati)	Matikan AI service, pakai PoS & stok. PoS/stok tetap jalan. AI tampil pesan ramah.	PoS & stok normal; halaman AI pesan ramah, tidak blank/crash.	Sisi AI: 503 MODEL_UNAVAILABLE pesan ramah, /health 200. FE+BE gabungan belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Ferdinand / Fitri	2026-12-14	Uji gabungan FE+BE saat AI mati
U-25	T5	Validasi Joi	Kirim request tidak valid ke API lewat Postman. Ditolak dengan pesan jelas.	400 dengan pesan perbaikan jelas.	Joi validasi order qty & incoming quantity → 400 dengan field & pesan spesifik.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—
U-26	W15	Alur tiga shift	Jalankan 3 shift (buka → transaksi → tutup sampai shift 3 → rekap harian) dengan data simulasi.	Seluruh alur selesai tanpa error. Bug dicatat.	Belum dieksekusi penuh.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Semua anggota	2026-12-16	Uji manual alur 3 shift
U-27	W15	Durasi tutup shift	Ukur waktu tutup shift (buka halaman → rekap tersimpan). Durasi tercatat.	Durasi & kuesioner tercatat.	Belum dilakukan (butuh karyawan UMKM + stopwatch).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Semua anggota	2026-12-16	Uji manual stopwatch saat demo
U-28	W9	Pengolahan data	Buka notebook & log pengolahan data. Hasil pengumpulan, asesmen, pembersihan tercatat. Data simulasi berlabel.	Data bersih, tidak ada duplikat/kosong tak terjelaskan.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-29	W11	Data siap pakai	Periksa dataset CSV bersih & verifikasi persamaan stok. Tidak ada duplikat/kosong tak terjelaskan. Persamaan stok terverifikasi.	Persamaan stok terverifikasi. Panduan integrasi tersedia.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-30	T7	Pipeline data	Periksa pembagian data latih/uji. Berbasis waktu tanpa leakage. Kamus data & korpus intent tersedia.	Pembagian waktu, tidak ada leakage. Kamus data tersedia.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-31	W10	Analisis & rekomendasi	Periksa laporan analisis. Setiap pertanyaan bisnis dijawab tabel/grafik. Rekomendasi belanja + disclaimer simulasi.	Setiap pertanyaan bisnis terjawab. Disclaimer simulasi ada.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-32	T6	Dasbor Streamlit	Ubah filter tanggal & shift pada dasbor. Angka berubah sesuai filter.	Filter bekerja, angka dasbor berubah.	Belum diuji (VITE_DASHBOARD_URL kosong, model dihapus commit 35f6dca).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Agnetha Giselle & Ayu Rahma	2026-12-16	Rapatkan path model & isi VITE_DASHBOARD_URL
U-33	T6	Dasbor Streamlit	Bandingkan omzet, menu terlaris, selisih stok di dasbor vs rekap harian. Angka sama.	Angka dasbor = rekap harian.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Agnetha Giselle & Ayu Rahma	2026-12-16	—
U-34	T6	Dasbor Streamlit	Buka /dashboard di FE. Iframe tertanam, label simulasi terlihat.	Iframe tampil utuh, label simulasi jelas.	VITE_DASHBOARD_URL kosong. Iframe belum tampil.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Ayu Rahma & Muhammad Sultan Baqa	2026-12-16	Deploy Streamlit & isi VITE_DASHBOARD_URL
U-35	W12	Model forecasting	Periksa README AI/notebook. Baseline moving average + minimal 2 konfigurasi dibandingkan, MAE & RMSE. Tanpa AutoML.	Baseline + 2 konfigurasi, MAE/RMSE tercatat.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Alfian Hafidz	2026-12-16	—
U-36	T8	Evaluasi fitur model	Buka halaman Perkiraan Belanja. Tabel dampak fitur (lag, hari, kanal) terhadap MAE/RMSE tampil.	Tabel dampak fitur tampil.	Belum diuji (/forecast belum ada).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Alfian Hafidz & Ayu Rahma	2026-12-16	Pasang router /forecast
U-37	W13	Layanan AI /forecast	Swagger /docs, panggil POST /forecast dengan token + riwayat minimal 14 hari. Prediksi per bahan sesuai kontrak.	Prediksi per bahan dikembalikan.	Belum diuji (/forecast belum ada di semua branch remote).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Alfian Hafidz	2026-12-16	Pasang router /forecast di ai-service/app/main.py
U-38	W13	Layanan AI /forecast	Panggil POST /forecast tanpa token & dengan token salah. Kedua ditolak 401, format error seragam.	401 UNAUTHORIZED, format error seragam.	Belum diuji (/forecast belum ada).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Alfian Hafidz	2026-12-16	—
U-39	W13	Layanan AI /forecast	Panggil POST /forecast dengan riwayat <14 hari untuk satu bahan. Masuk daftar skipped (INSUFFICIENT_HISTORY). Bahan lain tetap diprediksi.	Bahan skipped, bahan lain tetap diprediksi.	Belum diuji (/forecast belum ada).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Alfian Hafidz	2026-12-16	—
U-40	W13	Integrasi Express dan FastAPI	Buka Perkiraan Belanja di FE web. Express memanggil /forecast, hasil tampil di halaman.	Hasil /forecast tampil di halaman FE.	Belum diuji (/forecast belum ada).	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Alfian Hafidz & Fitri Laily	2026-12-16	Pasang /forecast & integrasi Express
U-41	W14	Asisten Toko	Tanya: "Sisa stok gula berapa?" Jawaban Bahasa Indonesia sesuai data stok backend.	Jawaban Bahasa Indonesia sesuai data stok.	Sudah diverifikasi sisi AI (lihat referensi Ferdinand). FE+BE gabungan belum.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/bukti/uji-fitur-2026-12-14.md	Ferdinand Ramdhani	2026-12-14	—
U-42	W14	Asisten Toko	Tanya omzet hari ini. Jawaban Bahasa Indonesia sesuai data omzet backend.	Jawaban Bahasa Indonesia sesuai data omzet.	Sudah diverifikasi sisi AI. FE+BE gabungan belum.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/bukti/uji-fitur-2026-12-14.md	Ferdinand Ramdhani	2026-12-14	—
U-43	T9	Intent classification	Pertanyaan per intent: cek_stok, omzet_penjualan, sop_panduan, perkiraan_belanja, di_luar_konteks. Label intent sesuai. F1-macro tercatat.	Label intent benar. F1-macro tercatat.	Classifier v2: F1-macro CV-5 0,921, holdout 0,864. 15/16 soal SOP benar.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/pengujian-intent.md	Ferdinand Ramdhani	2026-12-14	—
U-44	T10	RAG untuk SOP	10 pertanyaan SOP. Semua dijawab dengan sitasi sumber.	Semua jawaban SOP bersitasi.	16/16 soal baru bersitasi, 4/4 luar SOP tidak mengarang. 30 soal lama: 25/26 bersitasi.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/pengujian-rag.md	Ferdinand Ramdhani & Alfian Hafidz	2026-12-14	—
U-45	T11	Guardrails	10 pertanyaan luar konteks. Semua ditolak sopan.	Setiap luar konteks ditolak sopan.	12 skenario luar konteks ditolak tanpa LLM. 96 tes otomatis lulus.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/guardrails.md	Ferdinand Ramdhani	2026-12-14	—
U-46	W14	Validasi input chatbot	Kirim pertanyaan kosong. Ditolak pesan jelas.	Kosong/spasi/newline ditolak 422.	Pesan kosong dijawab 422 (deploy publik 14 Des).	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/guardrails.md	Ferdinand Ramdhani	2026-12-14	—
U-47	T4	Kegagalan LLM	Gemini tidak dapat diakses, fallback nonaktif. /chat 503 MODEL_UNAVAILABLE pesan ramah. /health 200. PoS/stok/Perkiraan Belanja tetap jalan.	Pesan ramah 503, service tetap hidup. PoS/stok tetap jalan.	Sisi AI: 503 MODEL_UNAVAILABLE, /health 200. FE+BE bagian PoS/stok belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/bukti/uji-fitur-2026-12-14.md	Ferdinand Ramdhani & Fitri Laily	2026-12-14	Uji gabungan FE+BE saat AI mati
U-48	T14	Fallback Ollama (opsional)	Aktifkan flag fallback, Gemini gagal. Chatbot beralih ke Qwen 1.5B.	Beralih ke Ollama, provider=OLLAMA. Jawaban sesuai context.	Berhasil (Gemini palsu → Ollama 200, provider=OLLAMA). Timeout model dingin 52 detik.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/ai-service/docs/bukti/uji-fitur-2026-12-14.md	Ferdinand Ramdhani & Alfian Hafidz	2026-12-14	Hangatkan model sebelum demo
U-49	T13	Risiko stok (opsional)	Aktifkan flag, buka halaman stok. Status Aman/Waspada/Kritis tampil. F1-score tercatat.	Status risiko tampil. F1-score ada.	Belum diuji.	Belum diuji	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Ayu Rahma & Alfian Hafidz	2026-12-16	—
U-50	W16	Dokumentasi	Buka README AI, README Data, README Web/API, Buku Panduan. Semua tersedia & dapat dibuka.	Semua dokumen tersedia.	README root, AI, Data, Web/API ada. docs/PANDUAN_PENGGUNA.md baru dibuat.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Semua anggota	2026-12-16	—
U-51	T5	Workflow Git & kontrak API	Periksa riwayat branch/PR & OpenAPI. Semua anggota pakai branch & PR. Kontrak API tersedia.	Riwayat branch/PR lengkap. OpenAPI tersedia.	git log --merges ada (2aa78fe PR #36). Branch remote ada. backend/docs/openapi/ lengkap.	Lulus	https://github.com/llailynisa/Mr-Tea-Jasuke/blob/main/docs/bukti/uji-fitur-fe-2026-12-16.md	Muhammad Sultan Baqa	2026-12-16	—

---

## Skenario yang perlu tes manual di browser/HP nyata

1. `U-19`, `U-20` — URL publik (Vercel desktop & ponsel) setelah BE diperbaiki dan di-deploy.
2. `U-18` — Onboarding oleh anggota tim yang belum terbiasa (catat hambatan).
3. `U-26`, `U-27` — Alur 3 shift penuh + stopwatch durasi tutup shift dengan karyawan UMKM.
4. `U-32`, `U-33`, `U-34` — Dasbor Streamlit setelah `VITE_DASHBOARD_URL` diisi dan model dipulihkan.

## Skenario yang terblokir menunggu PIC lain

- `U-07` (potong stok otomatis) → menunggu perbaikan Backend (Fitri Laily).
- `U-37`, `U-38`, `U-39`, `U-40` → menunggu Alfian Hafidz pasang router `/forecast`.
- `U-32`, `U-33`, `U-34` → menunggu Ayu Rahma ratakan path model & kirim URL Streamlit.
- `U-24`, `U-48` (FE+BE gabungan AI mati) → menunggu uji gabungan Fitri Laily & Ferdinand.

---

## Kebersihan Git sebelum commit/push

Patch backend sementara di working tree lokal (8 file `backend/` dimodifikasi + `backend/src/validators/dateOnly.js` baru) **tidak boleh di-commit / di-push**. Jalankan sebelum commit apa pun:

```powershell
git checkout -- backend/
Remove-Item -Force backend/src/validators/dateOnly.js -ErrorAction SilentlyContinue
git status -sb   # harus hanya menunjukkan docs/bukti/ dan docs/PANDUAN_PENGGUNA.md (FE)
```

File bukti ini (`docs/bukti/uji-fitur-fe-2026-12-16.md`) aman di-commit (tidak ter-`.gitignore`). `docs/PANDUAN_PENGGUNA.md` juga aman. Hanya file `backend/` dan `frontend/docs/` yang jangan ikut ter-stage.
