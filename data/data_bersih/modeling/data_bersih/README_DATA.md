# README Data & Pipeline Data Science — Mr.Tea & Jasuke (A26-CS164)

Folder `data/data_bersih/` berisi dataset bersih hasil pembersihan, notebook eksplorasi (EDA), skrip pelatihan model forecasting (W12/T8), klasifikasi risiko stok (T13), serta artefak model siap integrasi dengan backend/FastAPI dan dashboard Streamlit.

## 1. Struktur File

- `1_master_menu_takaran_clean.csv` — Daftar 41 menu beserta harga jual dan takaran pemakaian 15 bahan baku.
- `2_master_bahan_baku_clean.csv` — Daftar 15 bahan baku (`BHN-01` s.d. `BHN-15`), satuan, stok awal default, batas waspada, batas kritis, dan estimasi harga satuan.
- `3_transaksi_penjualan_shift_clean.csv` — Rekap penjualan per menu, shift, kanal (`Toko` / `Shopee Food`), dan metode bayar (`Cash` / `QRIS`), total 1.824 baris.
- `4_rekap_keuangan_harian_clean.csv` — Rekap keuangan harian (omset per shift, cash/QRIS, pajak Shopee, pengeluaran per pos, pendapatan bersih), total 75 hari.
- `5_log_stok_harian_bahan_clean.csv` — Log mutasi stok harian 15 bahan baku (stok awal, barang masuk, pemakaian sistem, stok fisik, selisih stok, target kebutuhan besok, status risiko), total 1.125 baris.
- `EDA Capstone.ipynb` — Notebook eksplorasi data menjawab 5 pertanyaan bisnis utama.
- `W12_T8_Forecasting_Bahan_Baku.ipynb` & `train_forecasting.py` — Pembuatan fitur T8, split berbasis waktu, evaluasi MAE/RMSE terhadap baseline Moving Average 7 Hari, dan ekspor model ke `models/forecast_model_v1.json`.
- `T13_Klasifikasi_Risiko_Stok.ipynb` & `train_risiko_stok.py` — Klasifikasi status risiko stok (`Aman`, `Waspada`, `Kritis`) beserta evaluasi F1-score dan ekspor ke `models/stock_risk_model_v1.json`.
- `models/` — Berisi artefak model JSON (`forecast_model_v1.json`, `stock_risk_model_v1.json`) dan tabel evaluasi CSV.

## 2. Catatan Sumber Data & Batasan Penting

Agar tidak terjadi salah tafsir saat presentasi atau demo ke pemilik UMKM (Rona Pavita), status data dibagi jelas menjadi tiga kategori:

1. **Data Asli (`1–14 November 2026`, 14 hari):** Berasal dari buku catatan penjualan dan pengeluaran harian UMKM Mr.Tea & Jasuke.
2. **Data Simulasi (`1 September–31 Oktober 2026`, 61 hari):** Dihasilkan secara sintetis mengikuti pola data asli untuk memenuhi panjang deret waktu minimum pemodelan.
3. **Asumsi Resep & Batas Stok (`Asumsi_Resep`):** Takaran gram/ml per menu di `1_master_menu_takaran_clean.csv` dan ambang batas `stok_min_waspada` / `stok_kritis` di `2_master_bahan_baku_clean.csv` masih bersifat asumsi teknis sementara hingga dikonfirmasi langsung oleh pemilik UMKM.

## 3. Cara Menjalankan Pipeline & Dashboard

1. Latih ulang model forecasting (W12/T8) dari folder `data/data_bersih`:
   ```bash
   python train_forecasting.py
   ```
2. Latih ulang model klasifikasi risiko stok (T13):
   ```bash
   python train_risiko_stok.py
   ```
3. Jalankan dashboard Streamlit (T6) dari root repositori:
   ```bash
   pip install -r dashboard/requirements.txt
   streamlit run dashboard/app.py
   ```
