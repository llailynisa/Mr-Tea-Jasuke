# Bukti uji forecast dan risiko stok (16 Desember 2026)

Penguji: Moh. Ferdinand Ramdhani (AE). Lingkungan: Python 3.11.14, pytest, uvicorn, Docker 512 MB.

## U-35 Model forecasting

- Artefak: `app/forecast/models/forecast_model_v1.json` + `evaluasi_metrik_forecasting.csv`.
- Baseline MA7, linear dasar, ridge T8, dan model terpilih dibandingkan pada data uji 1–13 November 2026.
- Tanpa AutoML. Rincian di `docs/pengujian-forecast.md` dan README AI.
- Hasil rata-rata MAE/RMSE: baseline 457,44/584,44; linear 607,94/688,38; ridge 591,28/660,08; terpilih 456,91/583,55.

## U-37 `/forecast` dengan token dan 14 hari

```
POST /forecast  (X-Service-Token benar, 14 hari riwayat)
HTTP 200
targetDate=2026-11-15, modelVersion=v1, selectedModel=terpilih_per_bahan
predictions[0] = {ingredientCode: BHN-02, predictedQty: 3097.14, recommendedRestock: 5904.84}
```

Prediksi per bahan dikembalikan sesuai kontrak. Bukti otomatis: `tests/test_forecast.py::test_kontrak_respons_lengkap`.

## U-38 `/forecast` tanpa token / token salah

```
POST /forecast tanpa header      -> 401 {"code":"UNAUTHORIZED","detail":"Token layanan tidak valid."}
POST /forecast token salah       -> 401 {"code":"UNAUTHORIZED","detail":"Token layanan tidak valid."}
```

Bukti otomatis: `tests/test_forecast.py::test_tanpa_token_ditolak`, `tests/test_chat_auth.py`.

## U-39 satu bahan dengan riwayat kurang dari 14 hari

```
14 hari total, BHN-06 hanya punya 12 entri
HTTP 200
predictions = [BHN-01]
skipped = [{ingredientId: 6, ingredientCode: "BHN-06", reason: "INSUFFICIENT_HISTORY"}]
```

Bahan lain tetap diprediksi. Bukti otomatis: `tests/test_forecast.py::test_bahan_dengan_riwayat_kurang_14_hari_masuk_skipped`.

## U-50 Risiko stok

Dengan `FEATURE_STOCK_RISK_MODEL=true` dan `VITE_FLAG_RISK_MODEL=true`:

```
POST /risk  (stok BHN-02 1.192,3 gram; batas kritis 1.500; batas waspada 4.000)
HTTP 200
riskLevel=KRITIS, probability=0.5955, modelVersion=v1
```

F1-macro model tercatat 0,7719 di artefak dan `docs/pengujian-forecast.md`. Bukti otomatis: `tests/test_risk.py`.

## Uji menyeluruh

```
pytest -q                     -> 116 passed
npm run typecheck             -> lulus
npm run test (frontend)       -> 122 passed
docker run --memory=512m      -> health/forecast/risk 200, docker stats ~179 MB / 512 MB
```

## Belum tercakup di bukti ini

- U-37/U-38/U-39 pada URL Render publik: kode dan Docker image siap, tetapi service publik harus di-redeploy agar `/forecast` dan `/risk` muncul di `/docs`. Bukti di atas berasal dari uvicorn lokal dan container Docker.
- U-40/U-22/U-24 perlu backend Express + database; bukan bagian uji AI Service murni.
- U-36 tampilan tabel dampak fitur perlu dibuka di browser setelah frontend memakai backend yang tersambung ke AI Service; mapping sudah diuji di `frontend/src/api/__tests__/mappers.test.ts`.
