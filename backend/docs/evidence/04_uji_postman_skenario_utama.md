# Uji Postman Skenario Utama & Tambahan

Seluruh hasil di bawah ini direkam dari eksekusi koleksi Postman (`18 Desember 2026`) pada environment **Lokal** (`http://localhost:3000/api/v1`).

## A. Skenario Utama (U-01 s.d. U-50)

| Kode | Skenario / Fitur Pengujian | Endpoint / Aksi | Hasil Aktual (Bukti Postman) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **U-01** | Catat order valid (`STORE`) | `POST /orders` | `201 Created`, total dihitung tepat (2 × Rp3.000 = Rp6.000) | PASS |
| **U-02** | Catat order valid (`SHOPEE_FOOD`) | `POST /orders` | `201 Created`, total dihitung tepat (2 × Rp3.000 = Rp6.000) | PASS |
| **U-03** | Validasi order qty `null` | `POST /orders` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-04** | Validasi order qty `0` | `POST /orders` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-05** | Validasi order qty `-2` | `POST /orders` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-06** | Lihat daftar menu & takaran resep | `GET /menu-items`, `GET /menu-items/1/recipe`, `GET /ingredients` | `200 OK`, menampilkan 40 varian menu (MNU-01 s.d. MNU-40), 7 bahan baku utama, beserta takaran resepnya | PASS |
| **U-07** | Pengurangan stok otomatis setelah transaksi | `GET /stock` | `200 OK`, setelah 4 cup Teh Ori (A) terjual: Daun Teh berkurang 20 g (1970 → 1950), Gula Pasir berkurang 100 g (4875 → 4775), Cup M berkurang 4 pcs (293 → 289) | PASS |
| **U-08** | Barang masuk valid | `POST /stock/incoming` | `201 Created`, stok Cup M bertambah +100 | PASS |
| **U-09a** | Validasi barang masuk `null` | `POST /stock/incoming` | `400 Bad Request` | PASS |
| **U-09b** | Validasi barang masuk `-50` | `POST /stock/incoming` | `400 Bad Request` | PASS |
| **U-10** | Peringatan stok minimum (kondisi normal) | `GET /stock/low` | `200 OK`, `data: []` karena seluruh stok berstatus `AMAN` | PASS |
| **U-11** | Buka Shift 1 | `POST /shifts/open` | `201 Created`, berhasil membuka Shift 1 (ID 13) | PASS |
| **U-12** | Tutup Shift 1 | `POST /shifts/{{shiftId}}/close` | `200 OK`, selisih stok fisik berhasil tercatat dan disesuaikan | PASS |
| **U-13** | Rekap harian | `GET /recaps/{{todayDate}}` | `200 OK`, menampilkan ringkasan rekap harian tanggal `2026-12-18` dengan total omzet Rp25.000 (4 pesanan) | PASS |
| **U-14** | Hak akses karyawan ke rekap (khusus `OWNER`) | `GET /recaps` | `403 Forbidden` | PASS |
| **U-14b** | Hak akses karyawan tambah menu (khusus `OWNER`) | `POST /menu-items` | `403 Forbidden` | PASS |
| **U-15** | Daftar menu & log pergerakan penyesuaian stok | `GET /menu-items`, `GET /stock/movements?type=ADJUSTMENT` | `200 OK`, menampilkan 40 varian menu dan 15 catatan penyesuaian stok (`ADJUSTMENT`) | PASS |
| **U-16** | Akses tanpa login | `GET /recaps` | `401 Unauthorized` | PASS |
| **U-22** | Proxy chat asisten toko & riwayat chat (referensi latensi Gemini) | `POST /chat`, `GET /chat/history` | `200 OK`, menjawab sisa stok Daun Teh (`1970.0 gram`, status `AMAN`) via provider `GEMINI` (**latensi `3020 ms`**), tersimpan di `sessionId` `sess-f2c1f8ea-c5bb-4842-b0a3-6688380fbdcc` | PASS |
| **U-25** | Validasi Joi (login tanpa password, order & barang masuk tidak valid) | `POST /auth/login`, `POST /orders`, `POST /stock/incoming` | `400 Bad Request` (`VALIDATION_ERROR`) | PASS |
| **U-26** | Siklus Shift 2 & Shift 3 hingga rekap otomatis | `POST /shifts/open`, `POST /shifts/{{shiftId}}/close` | Stok awal Shift 2 melanjutkan stok akhir fisik Shift 1; setelah Shift 3 ditutup, Rekap Harian `2026-12-18` otomatis terbentuk (`STORE` Rp9.000, `SHOPEE_FOOD` Rp16.000; `CASH` Rp9.000, `QRIS` Rp16.000) | PASS |
| **U-40** | Proxy forecast kebutuhan bahan baku | `POST /forecast` | `200 OK`, prediksi untuk `2026-12-19` model `terpilih_per_bahan` (MAE: `456.91`, RMSE: `583.55`, latensi `13 ms`) | PASS |
| **U-42** | Proxy chat asisten toko | `POST /chat` | `200 OK`, menjawab sisa stok Daun Teh via provider `GEMINI` | PASS |
| **U-50** | Proxy risiko stok | `GET /stock/risk` | `200 OK`, semua 7 bahan baku diprediksi berstatus `AMAN` | PASS |

## B. Pengujian Tambahan (Guardrail, Auth & Data Master)

| Fitur / Skenario | Endpoint / Aksi | Hasil Aktual (Bukti Postman) | Status |
| :--- | :--- | :--- | :--- |
| Health Check (dengan status DB) | `GET /api/v1/health` | `200 OK`, server dan database terhubung (*healthy*, *connected*) | PASS |
| Login Owner & Karyawan | `POST /auth/login` | `200 OK`, menghasilkan JWT untuk `OWNER` (Rona Pavita) dan `EMPLOYEE` (Kasir Shift) | PASS |
| Cek Profil & Config | `GET /auth/me`, `GET /config` | `200 OK` | PASS |
| CRUD Menu Baru | `POST /menu-items`, `PUT /menu-items/{{newMenuId}}/recipe`, `DELETE /menu-items/{{newMenuId}}` | `201 Created` untuk tambah, `200 OK` untuk atur resep dan nonaktifkan menu | PASS |
| Cek Shift Aktif | `GET /shifts/current` | `200 OK`, menampilkan tidak ada shift `OPEN` | PASS |
| Guardrail Order Tanpa Shift OPEN | `POST /orders` | `409 Conflict` (`SHIFT_NOT_OPEN`) | PASS |
| Guardrail Buka Shift 2 Lompat Urutan | `POST /shifts/open` | `409 Conflict` | PASS |
```[cite: 37, 76]

---