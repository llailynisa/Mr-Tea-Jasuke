# Laporan Pengujian Backend — Mr. Tea & Jasuke (A26-CS164)

## 1. Informasi Lingkungan & Deployment

| Komponen | Detail |
| :--- | :--- |
| **URL Backend (Production / Railway)** | `https://mr-tea-jasuke-production.up.railway.app` |
| **URL Backend (Lokal)** | `http://localhost:3000/api/v1` |
| **Repositori GitHub** | <https://github.com/llailynisa/Mr-Tea-Jasuke> |
| **Database Persisten** | PostgreSQL (Neon Tech) + Prisma ORM |

> **Catatan Lingkungan & Data Uji:** Pengujian skenario utama (U-01 s.d. U-50) dan skenario tambahan dijalankan pada environment **lokal** (`http://localhost:3000`) menggunakan data *seed*/uji PostgreSQL (Neon Tech), kecuali pada baris yang secara eksplisit diberi label **Railway**. Perbedaan angka stok antar sesi uji (misalnya `Daun Teh` `1970` pada U-07 vs. `2000` pada tes W3) terjadi karena pengujian dilakukan pada sesi/keadaan database yang berbeda.

## 2. Tabel Hasil Pengujian Skenario Utama dan Tambahan

Seluruh hasil di bawah ini direkam dari eksekusi koleksi Postman (kecuali yang diberi keterangan uji langsung ke AI Service).

| Kode | Lingkungan | Skenario / Fitur Pengujian | Endpoint / Aksi | Hasil Aktual (Bukti Postman) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **U-01** | Lokal | Catat order valid (`STORE`) | `POST /orders` | `201 Created`, total dihitung tepat (2 × Rp3.000 = Rp6.000) | PASS |
| **U-02** | Lokal | Catat order valid (`SHOPEE_FOOD`) | `POST /orders` | `201 Created`, total dihitung tepat (2 × Rp3.000 = Rp6.000) | PASS |
| **U-03** | Lokal | Validasi order qty `null` | `POST /orders` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-04** | Lokal | Validasi order qty `0` | `POST /orders` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-05** | Lokal | Validasi order qty `-2` | `POST /orders` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-06** | Lokal | Lihat daftar menu & takaran resep | `GET /menu-items`, `GET /menu-items/1/recipe`, `GET /ingredients` | `200 OK`, menampilkan 40 varian menu (MNU-01 s.d. MNU-40), 7 bahan baku utama, beserta takaran resepnya | PASS |
| **U-07** | Lokal | Pengurangan stok otomatis setelah transaksi | `GET /stock` | `200 OK`, setelah 4 cup Teh Ori (A) terjual: Daun Teh berkurang 20 g (1970 → 1950), Gula Pasir berkurang 100 g (4875 → 4775), Cup M berkurang 4 pcs (293 → 289) | PASS |
| **U-08** | Lokal | Barang masuk valid | `POST /stock/incoming` | `201 Created`, stok Cup M bertambah +100 | PASS |
| **U-09a** | Lokal | Validasi barang masuk `null` | `POST /stock/incoming` | `400 Bad Request` | PASS |
| **U-09b** | Lokal | Validasi barang masuk `-50` | `POST /stock/incoming` | `400 Bad Request` | PASS |
| **U-10** | Lokal | Peringatan stok minimum (kondisi normal) | `GET /stock/low` | `200 OK`, `data: []` karena seluruh stok berstatus `AMAN` | PASS |
| **U-11** | Lokal | Buka Shift 1 | `POST /shifts/open` | `201 Created`, berhasil membuka Shift 1 (ID 13) | PASS |
| **U-12** | Lokal | Tutup Shift 1 | `POST /shifts/{{shiftId}}/close` | `200 OK`, selisih stok fisik berhasil tercatat dan disesuaikan | PASS |
| **U-13** | Lokal | Rekap harian | `GET /recaps/{{todayDate}}` | `200 OK`, menampilkan ringkasan rekap harian tanggal `2026-12-18` dengan total omzet Rp25.000 (4 pesanan) | PASS |
| **U-14** | Lokal | Hak akses karyawan ke rekap (khusus `OWNER`) | `GET /recaps` | `403 Forbidden` | PASS |
| **U-14b** | Lokal | Hak akses karyawan tambah menu (khusus `OWNER`) | `POST /menu-items` | `403 Forbidden` | PASS |
| **U-15** | Lokal | Daftar menu & log pergerakan penyesuaian stok | `GET /menu-items`, `GET /stock/movements?type=ADJUSTMENT` | `200 OK`, menampilkan 40 varian menu dan 15 catatan penyesuaian stok (`ADJUSTMENT`) | PASS |
| **U-16** | Lokal | Akses tanpa login | `GET /recaps` | `401 Unauthorized` | PASS |
| **U-22** | Lokal | Proxy chat asisten toko & riwayat chat (referensi latensi Gemini) | `POST /chat`, `GET /chat/history` | `200 OK`, menjawab sisa stok Daun Teh (`1970.0 gram`, status `AMAN`) via provider `GEMINI` (**latensi `3020 ms`**), tersimpan di `sessionId` `sess-f2c1f8ea-c5bb-4842-b0a3-6688380fbdcc` | PASS |
| **U-25** | Lokal | Validasi Joi (login tanpa password, order & barang masuk tidak valid) | `POST /auth/login`, `POST /orders`, `POST /stock/incoming` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-26** | Lokal | Siklus Shift 2 & Shift 3 hingga rekap otomatis | `POST /shifts/open`, `POST /shifts/{{shiftId}}/close` | Stok awal Shift 2 melanjutkan stok akhir fisik Shift 1; setelah Shift 3 ditutup, Rekap Harian `2026-12-18` otomatis terbentuk (`STORE` Rp9.000, `SHOPEE_FOOD` Rp16.000; `CASH` Rp9.000, `QRIS` Rp16.000) | PASS |
| **U-40** | Lokal | Proxy forecast kebutuhan bahan baku | `POST /forecast` | `200 OK`, prediksi untuk `2026-12-19` model `terpilih_per_bahan` (MAE: `456.91`, RMSE: `583.55`, latensi `13 ms`) | PASS |
| **U-42** | Lokal | Proxy chat asisten toko | `POST /chat` | `200 OK`, menjawab sisa stok Daun Teh via provider `GEMINI` | PASS |
| **U-50** | Lokal | Proxy risiko stok | `GET /stock/risk` | `200 OK`, semua 7 bahan baku diprediksi berstatus `AMAN` | PASS |
| **W7** | **Railway** | Health check root URL publik Railway | `GET /` (`https://mr-tea-jasuke-production.up.railway.app/`) | `200 OK`, `{"success":true,"message":"Mr Tea Jasuke API is running","version":"v1"}` *(tidak menampilkan status koneksi DB; cek `/api/v1/health` untuk status DB)* | PASS |
| **W3** | Lokal | Validasi ketersediaan stok: order ditolak sebelum stok dipotong (`menuItemId: 1`, `quantity: 99999`) | `POST /orders` | `409 CONFLICT`, ditolak karena stok Daun Teh (butuh `499995 g`, tersedia `2000 g`), Gula Pasir (butuh `2499975 g`, tersedia `5000 g`), dan Cup M (butuh `99999 pcs`, tersedia `200 pcs`) tidak mencukupi. *Catatan: membuktikan penolakan sebelum pemotongan stok, bukan pengujian rollback parsial multi-item.* | PASS |
| **W3** | Lokal | Daftar stok menipis berisi bahan di bawah minimum | `GET /api/v1/stock/low` | `200 OK`, `BHN-01` Daun Teh: `currentStock: 2000`, `minStock: 2500`, `criticalStock: 150`, `status: "WASPADA"`. *Catatan: `minStock` BHN-01 diubah sementara dari `300` (data master awal) menjadi `2500` khusus untuk memicu respons stok menipis, lalu dikembalikan ke nilai semula.* | PASS |
| **W13, T3, T4** | Lokal | AI Service mati / tidak terjangkau saat memanggil forecast | `POST /api/v1/forecast` | **`503 Service Unavailable`**, `code: "AI_UNAVAILABLE"`, pesan ramah layanan AI tidak tersedia; Express tetap berjalan normal. *(Pengujian `POST /chat` dan `GET /stock/risk` saat AI mati belum dicatat terpisah.)* | PASS |
| **T4** | Lokal | Order tetap berhasil saat AI Service mati | `POST /api/v1/orders` | `201 Created`, Teh Ori (A) qty `2`, `totalAmount: 6000`; `BHN-01` tetap terdeteksi pada `lowStock` (`currentStock: 1990`). Fitur PoS tidak bergantung pada AI Service. | PASS |
| **W13, T3** | Lokal (AI Service langsung) | Forecast fallback saat total riwayat kosong (`< 14` hari) | `POST http://127.0.0.1:8000/forecast` | `200 OK`, `targetDate: "2026-12-19"`, `warnings: ["Riwayat harian tidak tersedia; fitur lag memakai data latih."]`; `BHN-01` diprediksi `predictedQty: 530.0`, `recommendedRestock: 730.0` (dihitung dari payload uji `currentStock: 100.0`, `minStock: 300.0` dengan rumus $\max(0, 530 + 300 - 100)$). *Catatan: kasus satu bahan masuk `skipped` (`INSUFFICIENT_HISTORY`) dirujuk ke pengujian AI Service (U-39), belum diuji melalui Express.* | PASS |
| **T2** | Lokal | Riwayat chat bertahan setelah backend restart | `POST /api/v1/chat`, lalu `GET /api/v1/chat/history?sessionId=...` setelah restart | Pesan `hai` tetap ditemukan setelah server di-restart (`sessionId: "uji-persistensi-20261218"`, `id: 5`, `success: true`, `latencyMs: 32`). *Catatan: `latencyMs: 32` berasal dari respons sapaan tanpa pemanggilan penuh LLM; gunakan **U-22** (`3020 ms`) sebagai referensi latensi Gemini.* | PASS |
| **T2** | Lokal | Field `modelVersion` pada riwayat chat | `GET /api/v1/chat/history?sessionId=...` | `modelVersion: null`; field belum terisi pada riwayat chat (dicatat sebagai keterbatasan yang diketahui). | BELUM TERISI |

## 3. Katalog Kode Error Integrasi AI

| Kode Error | HTTP Status | Asal Error | Arti & Perilaku |
| :--- | :--- | :--- | :--- |
| **`AI_UNAVAILABLE`** | `503` | Express Backend | Layanan AI (FastAPI) mati, timeout, atau tidak dapat dijangkau oleh Express. |
| **`MODEL_UNAVAILABLE`** | `503` | AI Service (FastAPI) | Server FastAPI hidup, tetapi panggilan ke Gemini API gagal atau artefak model tidak dapat dimuat (dirujuk pada dokumentasi AI Service). |

## 4. Pengujian Tambahan (Guardrail, Auth & Data Master)

| Lingkungan | Fitur / Skenario | Endpoint / Aksi | Hasil Aktual (Bukti Postman) | Status |
| :--- | :--- | :--- | :--- | :--- |
| Lokal | Health Check (dengan status DB) | `GET /api/v1/health` | `200 OK`, server dan database terhubung (*healthy*, *connected*) | PASS |
| Lokal | Login Owner & Karyawan | `POST /auth/login` | `200 OK`, menghasilkan JWT untuk `OWNER` (Rona Pavita) dan `EMPLOYEE` (Kasir Shift) | PASS |
| Lokal | Cek Profil & Config | `GET /auth/me`, `GET /config` | `200 OK` | PASS |
| Lokal | CRUD Menu Baru | `POST /menu-items`, `PUT /menu-items/{{newMenuId}}/recipe`, `DELETE /menu-items/{{newMenuId}}` | `201 Created` untuk tambah, `200 OK` untuk atur resep dan nonaktifkan menu | PASS |
| Lokal | Cek Shift Aktif | `GET /shifts/current` | `200 OK`, menampilkan tidak ada shift `OPEN` | PASS |
| Lokal | Guardrail Order Tanpa Shift OPEN | `POST /orders` | `409 Conflict` (`SHIFT_NOT_OPEN`) | PASS |
| Lokal | Guardrail Buka Shift 2 Lompat Urutan | `POST /shifts/open` | `409 Conflict` | PASS |

## 5. Bukti Menjalankan Server Lokal (`npm run dev`)

```text
coding\Mr-Tea-Jasuke\backend> npm run dev

> mr-tea-jasuke-backend@1.0.0 dev
> nodemon src/server.js

[nodemon] 3.1.14
[nodemon] to restart at any time, enter `rs`
[nodemon] watching path(s): *.*
[nodemon] watching extensions: js,mjs,cjs,json
[nodemon] starting `node src/server.js`
[SERVER] Berjalan di port 3000 (development)
GET /api/v1/health 200 47.704 ms - 158
POST /api/v1/auth/login 200 290.958 ms - 395


```
## 6. Hasil Automated Test (`npm test`)
```text
(.venv) PS C:\Users\Lenovo\Documents\Kuliah\Dicoding\Mr-Tea-Jasuke\backend> npm test

> mr-tea-jasuke-backend@1.0.0 test
> node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand

(node:50696) ExperimentalWarning: VM Modules is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
 PASS  tests/integration/shift-flow.test.js
 PASS  tests/unit/validators.test.js
 PASS  tests/integration/order-stock.test.js
 PASS  tests/integration/auth.test.js
 PASS  tests/integration/ai-proxy.test.js

Test Suites: 5 passed, 5 total
Tests:       26 passed, 26 total
Snapshots:   0 total
Time:        4.632 s, estimated 8 s
```

- **Test Suites:** 5 passed, 5 total (`shift-flow.test.js`, `validators.test.js`, `order-stock.test.js`, `auth.test.js`, `ai-proxy.test.js`).
- **Tests:** 26 passed, 26 total.
- **Waktu Eksekusi:** `4.632 s`.