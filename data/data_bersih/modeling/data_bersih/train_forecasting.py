import json
from pathlib import Path
import numpy as np
import pandas as pd

# folder data bersih (mengikuti lokasi file script ini)
BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "models"
MODEL_DIR.mkdir(exist_ok=True)


def buat_fitur_harian(stok_df, jual_df):
    # pastikan kolom tanggal sudah format datetime
    stok = stok_df.copy()
    jual = jual_df.copy()
    stok["tanggal"] = pd.to_datetime(stok["tanggal"])
    jual["tanggal"] = pd.to_datetime(jual["tanggal"])

    # hitung porsi transaksi shopee food per hari dari data penjualan
    total_qty = jual.groupby("tanggal")["qty"].sum()
    shopee_qty = jual[jual["kanal"] == "Shopee Food"].groupby("tanggal")["qty"].sum()
    porsi_shopee = (shopee_qty / total_qty).fillna(0.0).rename("porsi_shopee").reset_index()

    df = stok.merge(porsi_shopee, on="tanggal", how="left")
    df["porsi_shopee"] = df["porsi_shopee"].fillna(0.0)

    # urutkan per bahan dan tanggal supaya tidak ada kebocoran data masa depan
    df = df.sort_values(["id_bahan", "tanggal"]).reset_index(drop=True)

    # fitur waktu dan lag pemakaian
    df["hari_num"] = df["tanggal"].dt.dayofweek
    df["is_weekend"] = (df["hari_num"] >= 5).astype(int)

    grp = df.groupby("id_bahan")["pemakaian_sistem"]
    df["lag_1"] = grp.shift(1)
    df["lag_7"] = grp.shift(7)
    df["rolling_mean_7"] = grp.transform(lambda s: s.rolling(7, min_periods=7).mean())

    # buang baris awal yang lag-nya masih kosong dan hari terakhir (14 nov)
    # karena target besok pada 14 nov tidak punya data realisasi 15 nov
    tanggal_terakhir = df["tanggal"].max()
    df = df[df["tanggal"] < tanggal_terakhir].dropna(subset=["lag_1", "lag_7", "rolling_mean_7"]).copy()
    return df


def latih_ridge(X_train, y_train, alpha=1.0):
    # standarisasi fitur manual pakai mean dan std dari data train saja
    mean = X_train.mean(axis=0)
    std = X_train.std(axis=0)
    std = np.where(std == 0, 1.0, std)

    Xs = (X_train - mean) / std
    # tambahkan kolom intercept (1)
    Xb = np.column_stack([np.ones(len(Xs)), Xs])

    # penalti ridge hanya ke bobot fitur, bukan ke intercept
    reg = np.eye(Xb.shape[1]) * alpha
    reg[0, 0] = 0.0

    w = np.linalg.solve(Xb.T @ Xb + reg, Xb.T @ y_train)
    return {
        "intercept": float(w[0]),
        "coef": [float(c) for c in w[1:]],
        "mean": [float(m) for m in mean],
        "std": [float(s) for s in std],
    }


def prediksi_model(model, X):
    mean = np.array(model["mean"])
    std = np.array(model["std"])
    coef = np.array(model["coef"])
    Xs = (X - mean) / std
    pred = model["intercept"] + Xs @ coef
    # pemakaian bahan tidak boleh negatif
    return np.clip(pred, 0.0, None)


def hitung_metrik(y_true, y_pred):
    mae = float(np.mean(np.abs(y_true - y_pred)))
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    return mae, rmse


def main():
    stok_df = pd.read_csv(BASE_DIR / "5_log_stok_harian_bahan_clean.csv")
    jual_df = pd.read_csv(BASE_DIR / "3_transaksi_penjualan_shift_clean.csv")

    df = buat_fitur_harian(stok_df, jual_df)

    # split berbasis waktu: train sep-okt (simulasi), test 1-13 nov (data asli penjualan)
    cutoff = pd.Timestamp("2026-10-31")
    fitur_dasar = ["pemakaian_sistem", "lag_1"]
    fitur_t8 = ["pemakaian_sistem", "lag_1", "lag_7", "rolling_mean_7", "hari_num", "is_weekend", "porsi_shopee"]

    hasil_evaluasi = []
    artefak_model = {
        "version": "v1",
        "cutoff_train": "2026-10-31",
        "fitur": fitur_t8,
        "models": {},
    }

    for id_bahan, data_bahan in df.groupby("id_bahan"):
        nama_bahan = data_bahan["nama_bahan"].iloc[0]
        satuan = data_bahan["satuan"].iloc[0]

        train = data_bahan[data_bahan["tanggal"] <= cutoff]
        test = data_bahan[data_bahan["tanggal"] > cutoff]

        y_train = train["kebutuhan_besok_aktual"].values.astype(float)
        y_test = test["kebutuhan_besok_aktual"].values.astype(float)

        # 1. baseline moving average 7 hari
        pred_ma = test["rolling_mean_7"].values.astype(float)
        mae_ma, rmse_ma = hitung_metrik(y_test, pred_ma)

        # 2. regresi linear sederhana tanpa fitur T8 (alpha sangat kecil)
        m_dasar = latih_ridge(train[fitur_dasar].values.astype(float), y_train, alpha=1e-4)
        pred_dasar = prediksi_model(m_dasar, test[fitur_dasar].values.astype(float))
        mae_dasar, rmse_dasar = hitung_metrik(y_test, pred_dasar)

        # 3. ridge regression dengan fitur T8 (lag, hari, porsi shopee)
        m_ridge = latih_ridge(train[fitur_t8].values.astype(float), y_train, alpha=5.0)
        pred_ridge = prediksi_model(m_ridge, test[fitur_t8].values.astype(float))
        mae_ridge, rmse_ridge = hitung_metrik(y_test, pred_ridge)

        # pilih model terbaik berdasarkan RMSE test
        pilihan = "ridge_t8" if rmse_ridge <= rmse_ma else "moving_average_7"

        hasil_evaluasi.append({
            "id_bahan": id_bahan,
            "nama_bahan": nama_bahan,
            "satuan": satuan,
            "n_train": len(train),
            "n_test": len(test),
            "mae_ma7": round(mae_ma, 2),
            "rmse_ma7": round(rmse_ma, 2),
            "mae_linear_dasar": round(mae_dasar, 2),
            "rmse_linear_dasar": round(rmse_dasar, 2),
            "mae_ridge_t8": round(mae_ridge, 2),
            "rmse_ridge_t8": round(rmse_ridge, 2),
            "model_terpilih": pilihan,
        })

        artefak_model["models"][id_bahan] = {
            "nama_bahan": nama_bahan,
            "satuan": satuan,
            "model_terpilih": pilihan,
            "ridge_t8": m_ridge,
            "test_mae_ridge": round(mae_ridge, 2),
            "test_rmse_ridge": round(rmse_ridge, 2),
            "test_mae_ma7": round(mae_ma, 2),
            "test_rmse_ma7": round(rmse_ma, 2),
        }

    eval_df = pd.DataFrame(hasil_evaluasi)
    eval_path = MODEL_DIR / "evaluasi_metrik_forecasting.csv"
    model_path = MODEL_DIR / "forecast_model_v1.json"

    eval_df.to_csv(eval_path, index=False)
    with open(model_path, "w", encoding="utf-8") as f:
        json.dump(artefak_model, f, indent=2, ensure_ascii=False)

    print("Evaluasi selesai. Rata-rata metrik 15 bahan:")
    print(f"Baseline MA-7   -> MAE: {eval_df['mae_ma7'].mean():.2f} | RMSE: {eval_df['rmse_ma7'].mean():.2f}")
    print(f"Linear Dasar    -> MAE: {eval_df['mae_linear_dasar'].mean():.2f} | RMSE: {eval_df['rmse_linear_dasar'].mean():.2f}")
    print(f"Ridge + Fitur T8-> MAE: {eval_df['mae_ridge_t8'].mean():.2f} | RMSE: {eval_df['rmse_ridge_t8'].mean():.2f}")
    print(f"File tersimpan di: {MODEL_DIR}")


if __name__ == "__main__":
    main()
