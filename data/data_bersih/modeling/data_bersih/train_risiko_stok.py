import json
from pathlib import Path
import numpy as np
import pandas as pd

# folder data bersih (mengikuti lokasi file script ini)
BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "models"
MODEL_DIR.mkdir(exist_ok=True)

LABEL_LIST = ["Aman", "Waspada", "Kritis"]
LABEL_TO_IDX = {label: i for i, label in enumerate(LABEL_LIST)}


def siapkan_data_risiko(stok_df, bahan_df):
    df = stok_df.merge(
        bahan_df[["id_bahan", "stok_min_waspada", "stok_kritis"]],
        on="id_bahan",
        how="left",
    )
    df["tanggal"] = pd.to_datetime(df["tanggal"])
    df = df.sort_values(["id_bahan", "tanggal"]).reset_index(drop=True)

    # fitur rasio stok fisik terhadap batas waspada dan kritis
    df["rasio_waspada"] = df["stok_akhir_fisik"] / df["stok_min_waspada"].replace(0, 1)
    df["rasio_kritis"] = df["stok_akhir_fisik"] / df["stok_kritis"].replace(0, 1)
    df["rasio_pemakaian"] = df["pemakaian_sistem"] / df["stok_min_waspada"].replace(0, 1)
    df["hari_num"] = df["tanggal"].dt.dayofweek
    df["target"] = df["status_risiko_stok"].map(LABEL_TO_IDX)
    return df


def softmax(z):
    z = z - np.max(z, axis=1, keepdims=True)
    exp_z = np.exp(z)
    return exp_z / np.sum(exp_z, axis=1, keepdims=True)


def latih_logreg_multiclass(X_train, y_train, lr=0.1, epochs=1500, l2=0.01):
    # standarisasi fitur dari data train
    mean = X_train.mean(axis=0)
    std = X_train.std(axis=0)
    std = np.where(std == 0, 1.0, std)
    Xs = (X_train - mean) / std

    n_samples, n_features = Xs.shape
    n_classes = len(LABEL_LIST)

    # bobot kelas supaya kelas Kritis yang jumlahnya sedikit tetap diperhatikan
    counts = np.bincount(y_train, minlength=n_classes).astype(float)
    class_weights = n_samples / (n_classes * np.maximum(counts, 1.0))
    sample_weights = class_weights[y_train][:, None]

    Y_onehot = np.eye(n_classes)[y_train]
    W = np.zeros((n_features, n_classes))
    b = np.zeros(n_classes)

    for _ in range(epochs):
        probs = softmax(Xs @ W + b)
        diff = (probs - Y_onehot) * sample_weights
        grad_W = (Xs.T @ diff) / n_samples + l2 * W
        grad_b = np.sum(diff, axis=0) / n_samples
        W -= lr * grad_W
        b -= lr * grad_b

    return {
        "labels": LABEL_LIST,
        "mean": [float(m) for m in mean],
        "std": [float(s) for s in std],
        "weights": [[float(v) for v in row] for row in W],
        "bias": [float(v) for v in b],
    }


def prediksi_risiko(model, X):
    mean = np.array(model["mean"])
    std = np.array(model["std"])
    W = np.array(model["weights"])
    b = np.array(model["bias"])
    Xs = (X - mean) / std
    probs = softmax(Xs @ W + b)
    return np.argmax(probs, axis=1), probs


def hitung_f1_per_kelas(y_true, y_pred):
    rows = []
    for idx, label in enumerate(LABEL_LIST):
        tp = int(np.sum((y_true == idx) & (y_pred == idx)))
        fp = int(np.sum((y_true != idx) & (y_pred == idx)))
        fn = int(np.sum((y_true == idx) & (y_pred != idx)))
        support = int(np.sum(y_true == idx))

        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

        rows.append({
            "kelas": label,
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "jumlah_data_test": support,
        })
    return pd.DataFrame(rows)


def main():
    stok_df = pd.read_csv(BASE_DIR / "5_log_stok_harian_bahan_clean.csv")
    bahan_df = pd.read_csv(BASE_DIR / "2_master_bahan_baku_clean.csv")

    df = siapkan_data_risiko(stok_df, bahan_df)
    fitur = ["rasio_waspada", "rasio_kritis", "rasio_pemakaian", "selisih_stok", "hari_num"]

    # split berbasis waktu (train sep-okt, test 1-14 nov)
    cutoff = pd.Timestamp("2026-10-31")
    train = df[df["tanggal"] <= cutoff]
    test = df[df["tanggal"] > cutoff]

    X_train = train[fitur].values.astype(float)
    y_train = train["target"].values.astype(int)
    X_test = test[fitur].values.astype(float)
    y_test = test["target"].values.astype(int)

    model = latih_logreg_multiclass(X_train, y_train)
    y_pred, _ = prediksi_risiko(model, X_test)

    eval_df = hitung_f1_per_kelas(y_test, y_pred)
    akurasi = float(np.mean(y_test == y_pred))
    macro_f1 = float(eval_df["f1_score"].mean())
    weighted_f1 = float(
        np.sum(eval_df["f1_score"] * eval_df["jumlah_data_test"]) / len(y_test)
    )

    ringkasan = pd.DataFrame([
        {
            "kelas": "Macro Average",
            "precision": round(float(eval_df["precision"].mean()), 4),
            "recall": round(float(eval_df["recall"].mean()), 4),
            "f1_score": round(macro_f1, 4),
            "jumlah_data_test": len(y_test),
        },
        {
            "kelas": "Weighted Average",
            "precision": round(float(np.sum(eval_df["precision"] * eval_df["jumlah_data_test"]) / len(y_test)), 4),
            "recall": round(akurasi, 4),
            "f1_score": round(weighted_f1, 4),
            "jumlah_data_test": len(y_test),
        },
    ])
    eval_final = pd.concat([eval_df, ringkasan], ignore_index=True)

    artefak = {
        "version": "v1",
        "cutoff_train": "2026-10-31",
        "fitur": fitur,
        "akurasi_test": round(akurasi, 4),
        "macro_f1_test": round(macro_f1, 4),
        "weighted_f1_test": round(weighted_f1, 4),
        "model": model,
    }

    eval_final.to_csv(MODEL_DIR / "evaluasi_metrik_risiko.csv", index=False)
    with open(MODEL_DIR / "stock_risk_model_v1.json", "w", encoding="utf-8") as f:
        json.dump(artefak, f, indent=2, ensure_ascii=False)

    print(f"Akurasi Test : {akurasi:.4f}")
    print(f"Macro F1     : {macro_f1:.4f}")
    print(f"Weighted F1  : {weighted_f1:.4f}")
    print(eval_final.to_string(index=False))


if __name__ == "__main__":
    main()
