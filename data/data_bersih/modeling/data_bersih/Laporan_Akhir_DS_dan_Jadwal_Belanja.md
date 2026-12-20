# Laporan Akhir Data Science & Rekomendasi Jadwal Belanja UMKM Mr.Tea & Jasuke (W10 & W16)

**Tim:** A26-CS164 | **Track:** Data Science Specialist  
**Periode Data:** 1 September – 14 November 2026 (61 hari Simulasi + 14 hari Asli)  
**PIC UMKM:** Rona Pavita

## 1. Ringkasan Keuangan & Penjualan (Data Asli vs Simulasi)

- **Data Asli (1–14 Nov 2026, 14 hari):** Total omset kotor **Rp6.354.008** (rata-rata **Rp453.858/hari**), total pengeluaran **Rp2.587.000** (rata-rata **Rp184.786/hari**), dan pendapatan bersih **Rp3.767.008** (rata-rata **Rp269.072/hari**).
- **Data Simulasi (1 Sep–31 Okt 2026, 61 hari):** Total omset kotor **Rp28.258.000** (rata-rata **Rp463.246/hari**), pengeluaran **Rp10.203.000**, dan pendapatan bersih **Rp18.055.000**.
- **Menu Terlaris (75 hari):** **Teh Ori 3K (`MNU-01`)** mendominasi penjualan dengan **5.999 cup** (omset **Rp17.997.000**), diikuti **Jeruk Peras 4K (`MNU-03`)** sebanyak **959 cup** (**Rp3.836.000**) dan **Es Batu Tambahan (`MNU-41`)** sebanyak **274 unit** (**Rp547.000**).

## 2. Hasil Pemodelan Forecasting Kebutuhan Bahan Baku (W12 & T8)

Pemodelan menggunakan skema *time-series split* tanpa *data leakage*:
- **Data Train:** 8 September – 31 Oktober 2026 (54 hari/bahan, setelah pemotongan 7 hari awal untuk `lag_7`).
- **Data Test:** 1 – 13 November 2026 (13 hari/bahan, 100% berbasis penjualan asli).
- **Fitur T8:** `pemakaian_sistem`, `lag_1`, `lag_7`, `rolling_mean_7`, `hari_num`, `is_weekend`, dan `porsi_shopee`.

| Model | Rata-rata MAE (15 Bahan) | Rata-rata RMSE (15 Bahan) | Catatan |
| :--- | :---: | :---: | :--- |
| Baseline Moving Average 7 Hari | **457.44** | **584.44** | Paling stabil di 12 bahan utama saat transisi data simulasi ke data asli |
| Linear Regression Dasar (`pemakaian_sistem`, `lag_1`) | 607.94 | 688.38 | Error tertinggi karena belum memakai konteks mingguan & kanal |
| Ridge Regression + Fitur T8 | 591.28 | 660.08 | Lebih baik dari Linear Dasar dan unggul atas MA-7 pada `BHN-06` (Cup L), `BHN-12` (Bubuk Varian), dan `BHN-13` (Pangsit Mentah) |

**Keputusan Integrasi FastAPI:** Artefak `models/forecast_model_v1.json` menyimpan parameter `ridge_t8` sekaligus kolom `model_terpilih` per bahan sehingga layanan AI otomatis memakai model dengan RMSE terendah untuk masing-masing bahan. Saat data asli UMKM sudah terkumpul lebih dari 30–60 hari penuh, bobot Ridge dapat dilatih ulang agar pola mingguan lebih akurat.

## 3. Hasil Klasifikasi Risiko Stok (T13)

Model klasifikasi multikelas (`Aman`, `Waspada`, `Kritis`) menggunakan fitur rasio stok fisik terhadap batas waspada/kritis (`rasio_waspada`, `rasio_kritis`, `rasio_pemakaian`, `selisih_stok`, `hari_num`) dengan *class weighting* untuk menjaga deteksi kelas `Kritis`.

- **Akurasi Test (1–14 Nov 2026, 210 baris):** **88.57%**
- **Weighted F1-Score:** **0.8958** | **Macro F1-Score:** **0.7719**
- **Recall Kelas Kritis:** **100%** (seluruh 6 kejadian stok kritis terdeteksi tanpa terlewat).

## 4. Rekomendasi Jadwal Belanja Bahan Baku (W10)

Berdasarkan rata-rata pemakaian harian (`pemakaian_sistem`), daya tahan stok awal (`stok_awal_default / rata_pakai`), dan frekuensi hari berisiko (`Waspada`/`Kritis`) selama 75 hari:

| Kategori Belanja | Bahan Baku | Rata-rata Pakai / Hari | Daya Tahan Stok Awal | Hari Berisiko (dari 75 hari) | Rekomendasi Siklus Belanja |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Kritis / Cepat Habis** | Es Batu (`BHN-04`) | 14.363 gram | 1,4 hari | 24 hari | **Setiap hari** (pagi sebelum Shift 1) |
| **Kritis / Cepat Habis** | Air Galon (`BHN-03`) | 24.076 ml (~1,3 galon) | 2,4 hari | 30 hari | **Setiap 1–2 hari** (minimal 2 galon cadangan) |
| **Kritis / Cepat Habis** | Cup M (`BHN-05`) & Sedotan/Kresek (`BHN-08`) | 102 pcs & 115 pcs | 2,4 – 2,6 hari | 27 & 21 hari | **Setiap 2 hari** (pesan ulang saat sisa < 80 pcs) |
| **Menengah (2–3x / Minggu)** | Bubuk Varian (`BHN-12`), Gas LPG (`BHN-15`), Gula Pasir (`BHN-02`), Daun Teh (`BHN-01`) | 404 g / 631 g / 2.715 g / 446 g | 3,7 – 6,7 hari | 16 – 23 hari | **Setiap 3–4 hari** (stok ulang setiap Senin & Kamis) |
| **Mingguan** | Jagung Manis (`BHN-09`), Pangsit (`BHN-13`), Keju (`BHN-10`), Cilok (`BHN-14`), Susu Kental (`BHN-11`), Cup L (`BHN-06`), Cup Jasuke (`BHN-07`) | Variatif (rendah–sedang) | 8,5 – 25,6 hari | 3 – 14 hari | **Setiap 1 minggu sekali** (evaluasi setiap akhir pekan) |

**Catatan Penting:** Rekomendasi gramasi dan ambang batas belanja di atas masih mengacu pada takaran resep asumsi (`Asumsi_Resep`) serta sebagian data simulasi. Sebelum diterapkan penuh di operasional, angka takaran di `1_master_menu_takaran_clean.csv` dan batas minimum di `2_master_bahan_baku_clean.csv` perlu divalidasi langsung bersama Rona Pavita saat sesi demo UMKM.
