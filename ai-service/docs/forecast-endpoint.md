# Endpoint `POST /forecast` dan `POST /risk` (W13, T8, T13)

Perkiraan pemakaian bahan H+1 dan klasifikasi risiko stok. Keduanya hanya dipanggil Express dengan header `X-Service-Token`.

## Alur

```
Frontend → Express → AI Service (/forecast atau /risk)
```

Express menyusun `ingredients` dari tabel bahan aktif dan `history` 14 hari dari mutasi stok serta pesanan, lalu mengirimkannya. AI Service tidak mengakses database.

## Request

```json
{
  "targetDate": "2026-11-15",
  "ingredients": [
    {
      "ingredientId": 1,
      "ingredientCode": "BHN-01",
      "currentStock": 2000,
      "minStock": 800,
      "criticalStock": 350
    }
  ],
  "history": [
    {
      "date": "2026-11-14",
      "usage": [{ "ingredientId": 1, "usedStock": 1530.8 }],
      "shopeeShare": 0.1
    }
  ]
}
```

- `targetDate` wajib setelah tanggal terakhir `history` (422 bila tidak).
- `history` minimal 14 hari per bahan agar semua prediksi dihitung. Bila total riwayat kurang dari 14 hari, service memakai 7 hari terakhir data latih dan menambahkan `warnings`. Bila total riwayat cukup tetapi satu bahan kurang dari 14 hari, bahan itu masuk `skipped` dengan alasan `INSUFFICIENT_HISTORY` dan bahan lain tetap diprediksi.
- `shopeeShare` boleh `null`; fitur kanal memakai rata-rata data latih.
- `ingredients` minimal satu.

## Respons `/forecast`

```json
{
  "targetDate": "2026-11-15",
  "warnings": [],
  "modelVersion": "v1",
  "selectedModel": "terpilih_per_bahan",
  "metrics": { "name": "terpilih_per_bahan", "type": "MODEL", "features": ["lag_1"], "mae": 456.91, "rmse": 583.55 },
  "modelComparison": [
    { "name": "baseline_ma7", "type": "BASELINE", "features": [], "mae": 457.44, "rmse": 584.44 },
    { "name": "linear_dasar", "type": "MODEL", "features": ["lag_1"], "mae": 607.94, "rmse": 688.38 },
    { "name": "ridge_t8", "type": "MODEL", "features": ["lag_1", "lag_7", "day_of_week", "channel"], "mae": 591.28, "rmse": 660.08 },
    { "name": "terpilih_per_bahan", "type": "MODEL", "features": ["lag_1", "lag_7", "day_of_week", "channel"], "mae": 456.91, "rmse": 583.55 }
  ],
  "skipped": [],
  "predictions": [
    {
      "ingredientId": 1,
      "ingredientCode": "BHN-01",
      "ingredientName": "Daun Teh",
      "unit": "gram",
      "predictedQty": 110.0,
      "currentStock": 2000.0,
      "minStock": 800.0,
      "recommendedRestock": 0.0
    }
  ]
}
```

`predictedQty` adalah perkiraan pemakaian pada `targetDate`. `recommendedRestock = max(0, predictedQty + minStock - currentStock)`. Bahan yang riwayatnya kurang dari 14 hari masuk `skipped` (`INSUFFICIENT_HISTORY`); bahan yang tidak punya model masuk `skipped` (`MODEL_NOT_FOUND`) dan dicatat di `warnings`.

## Respons `/risk`

Input sama dengan `/forecast`. Respons berupa array:

```json
[
  {
    "ingredientId": 2,
    "ingredientCode": "BHN-02",
    "ingredientName": "Gula Pasir",
    "currentStock": 1192.3,
    "riskLevel": "KRITIS",
    "probability": 0.5955,
    "modelVersion": "v1"
  }
]
```

Fitur model: rasio stok terhadap batas waspada dan kritis, rasio pemakaian terakhir, selisih stok, dan hari dalam minggu. Selisih stok diisi 0 karena Express tidak mengirim stok fisik; ini batasan yang diketahui.

## Error

| Kode | Arti |
| ---- | ---- |
| 401 `UNAUTHORIZED` | `X-Service-Token` salah atau `AI_SERVICE_TOKEN` belum diset |
| 422 | Validasi Pydantic gagal (input kosong, `targetDate` mundur, nilai negatif) |
| 503 `MODEL_UNAVAILABLE` | Artefak model tidak dapat dimuat |
| 500 `INTERNAL_ERROR` | Kesalahan tak terduga |

## Artefak

| File | Isi |
| ---- | --- |
| `app/forecast/models/forecast_model_v1.json` | Koefisien per bahan, model terpilih, metrik uji |
| `app/forecast/models/evaluasi_metrik_forecasting.csv` | MAE/RMSE per bahan untuk baseline, linear, ridge |
| `app/forecast/models/fallback_history.json` | Tujuh hari terakhir data latih untuk riwayat kosong |
| `app/risk/models/stock_risk_model_v1.json` | Bobot logistik multikelas dan metrik uji |

Artefak disalin dari `data/data_bersih/modeling/models/` dan dimuat sekali saat startup.
