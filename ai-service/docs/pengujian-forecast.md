# Catatan Pengujian: `/forecast` dan `/risk` (W12, W13, T8, T13)

AI Service · Penguji: Moh. Ferdinand Ramdhani (AE) · Tanggal uji: 2026-12-16 · Lingkungan: Python 3.11.14, pytest 9.x

## 1. Ringkasan

| Yang diuji | Cara | Hasil |
| ---------- | ---- | ----- |
| Seluruh test suite AI Service | `pytest -q` | **116 lulus** |
| Kontrak `/forecast` | `tests/test_forecast.py` (11 tes) | 200, respons lengkap, `recommendedRestock` sesuai formula |
| Kontrak `/risk` | `tests/test_risk.py` (9 tes) | 200, label valid, `probability` 0–1 |
| Auth kedua endpoint | Test tanpa token | 401 `UNAUTHORIZED` |
| Validasi target dan input | `targetDate` mundur, `ingredients` kosong | 422 |
| Riwayat kosong/kurang | `history=[]` dan 5 hari | 200 + `warnings`, memakai data latih |
| Riwayat satu bahan <14 hari | 14 hari total, satu bahan 12 entri | Bahan itu `skipped` `INSUFFICIENT_HISTORY`, bahan lain tetap diprediksi |
| Stok habis | `currentStock=0` | `KRITIS` |
| Stok melimpah | `currentStock=50000` | `AMAN`, probabilitas ±1,0 |

## 2. Perintah

```bash
cd ai-service
python3.11 -m venv .venv && source .venv/bin/activate
pip install -r requirements-chat.txt pytest
pytest -q
```

Hasil terakhir:

```
116 passed, 1 warning in 1.98s
```

## 3. Evaluasi forecasting (artefak DS)

Data uji: 1–13 November 2026, split berbasis waktu. Rata-rata sederhana 15 bahan dengan satuan berbeda; gunakan hanya untuk membandingkan konfigurasi.

| Konfigurasi | MAE | RMSE |
| ----------- | --- | ---- |
| Baseline moving average 7 hari | 457,44 | 584,44 |
| Linear dasar (`lag_1`) | 607,94 | 688,38 |
| Ridge + fitur T8 | 591,28 | 660,08 |
| Terpilih per bahan | 456,91 | 583,55 |

Model terpilih: `moving_average_7` untuk 12 bahan, `ridge_t8` untuk 3 bahan (`BHN-06`, `BHN-12`, `BHN-13`). Detail per bahan ada di `app/forecast/models/evaluasi_metrik_forecasting.csv`.

## 4. Evaluasi risiko stok (artefak DS)

| Metrik | Nilai |
| ------ | ----- |
| Akurasi | 0,8857 |
| F1-macro | 0,7719 |
| F1-weighted | 0,8958 |
| F1 `Aman` | 0,9450 |
| F1 `Waspada` | 0,7391 |
| F1 `Kritis` | 0,6316 |

Contoh uji nyata: BHN-02 pada 2026-11-14 memiliki stok 1.192,3 gram (batas kritis 1.500, batas waspada 4.000) dan diprediksi `KRITIS` dengan probabilitas 0,5955. Stok 0 diprediksi `KRITIS` (0,8086); stok 50.000 diprediksi `AMAN` (1,0).

## 5. Batasan

- Selisih stok fisik tidak tersedia saat serving, sehingga fitur `selisih_stok` diisi 0.
- Rata-rata MAE/RMSE antar bahan mencampur satuan gram, ml, dan pcs; angka ini bukan kualitas absolut.
- Model risiko tidak melihat tren penjualan menu, hanya rasio stok dan pemakaian terakhir.
- Jika total `history` kurang dari 14 hari, prediksi memakai data latih November 2026, bukan data toko terbaru; respons menandai lewat `warnings`. Bila total cukup tetapi satu bahan kurang dari 14 hari, bahan itu masuk `skipped`.
- Bahan baru tanpa entri model akan dilewati dan dicatat di `warnings`.
