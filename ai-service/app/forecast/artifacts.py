"""Artefak model forecasting dan metrik evaluasi (W12/T8)."""

import csv
import json
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

_DIR = Path(__file__).parent / "models"


class ModelError(Exception):
    pass


@lru_cache(maxsize=1)
def artefak() -> dict:
    try:
        return json.loads((_DIR / "forecast_model_v1.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ModelError("Model perkiraan belum tersedia.") from exc


@lru_cache(maxsize=1)
def metrik_per_bahan() -> dict[str, dict]:
    try:
        with (_DIR / "evaluasi_metrik_forecasting.csv").open(newline="", encoding="utf-8") as f:
            return {row["id_bahan"]: row for row in csv.DictReader(f)}
    except (OSError, ValueError) as exc:
        raise ModelError("Metrik model perkiraan belum tersedia.") from exc


@lru_cache(maxsize=1)
def riwayat_cadangan() -> dict:
    try:
        return json.loads((_DIR / "fallback_history.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ModelError("Riwayat cadangan belum tersedia.") from exc


def load() -> None:
    artefak()
    metrik_per_bahan()
    riwayat_cadangan()


def _rata(nilai: list[float]) -> float:
    return round(sum(nilai) / len(nilai), 2) if nilai else 0.0


@lru_cache(maxsize=1)
def ringkasan_metrik() -> list[dict]:
    rows = list(metrik_per_bahan().values())
    if not rows:
        raise ModelError("Metrik model perkiraan kosong.")
    terpilih_mae = [
        float(row["mae_ridge_t8"] if row["model_terpilih"] == "ridge_t8" else row["mae_ma7"])
        for row in rows
    ]
    terpilih_rmse = [
        float(row["rmse_ridge_t8"] if row["model_terpilih"] == "ridge_t8" else row["rmse_ma7"])
        for row in rows
    ]
    return [
        {
            "name": "baseline_ma7",
            "type": "BASELINE",
            "features": [],
            "mae": _rata([float(row["mae_ma7"]) for row in rows]),
            "rmse": _rata([float(row["rmse_ma7"]) for row in rows]),
        },
        {
            "name": "linear_dasar",
            "type": "MODEL",
            "features": ["lag_1"],
            "mae": _rata([float(row["mae_linear_dasar"]) for row in rows]),
            "rmse": _rata([float(row["rmse_linear_dasar"]) for row in rows]),
        },
        {
            "name": "ridge_t8",
            "type": "MODEL",
            "features": ["lag_1", "lag_7", "day_of_week", "channel"],
            "mae": _rata([float(row["mae_ridge_t8"]) for row in rows]),
            "rmse": _rata([float(row["rmse_ridge_t8"]) for row in rows]),
        },
        {
            "name": "terpilih_per_bahan",
            "type": "MODEL",
            "features": ["lag_1", "lag_7", "day_of_week", "channel"],
            "mae": _rata(terpilih_mae),
            "rmse": _rata(terpilih_rmse),
        },
    ]


def prediksi_bahan(kode: str, seri: list[float], target: date, porsi_shopee: float | None) -> float | None:
    """Prediksi pemakaian satu bahan pada hari setelah data terakhir."""
    if not seri or kode not in artefak()["models"]:
        return None

    data = artefak()["models"][kode]
    ref = target - timedelta(days=1)
    hari_num = float(ref.weekday())
    nilai = {
        "pemakaian_sistem": seri[-1],
        "lag_1": seri[-2] if len(seri) >= 2 else seri[-1],
        "lag_7": seri[-8] if len(seri) >= 8 else seri[0],
        "rolling_mean_7": sum(seri[-7:]) / 7,
        "hari_num": hari_num,
        "is_weekend": 1.0 if hari_num >= 5 else 0.0,
        "porsi_shopee": porsi_shopee
        if porsi_shopee is not None
        else data["ridge_t8"]["mean"][artefak()["fitur"].index("porsi_shopee")],
    }

    if data["model_terpilih"] == "ridge_t8":
        ridge = data["ridge_t8"]
        x = [nilai[f] for f in artefak()["fitur"]]
        xs = [
            (v - mean) / (std if std else 1.0)
            for v, mean, std in zip(x, ridge["mean"], ridge["std"])
        ]
        pred = ridge["intercept"] + sum(c * v for c, v in zip(ridge["coef"], xs))
    else:
        pred = nilai["rolling_mean_7"]

    return max(0.0, pred)
