"""Klasifikasi risiko stok dari model logistik multikelas (T13)."""

import json
import math
from functools import lru_cache
from pathlib import Path

from app.forecast import artifacts as forecast_artifacts
from app.forecast import features
from app.forecast.schemas import ForecastRequest
from app.risk.schemas import StockRiskItem

_DIR = Path(__file__).parent / "models"
_LABEL = {"Aman": "AMAN", "Waspada": "WASPADA", "Kritis": "KRITIS"}


class ModelError(Exception):
    pass


@lru_cache(maxsize=1)
def artefak() -> dict:
    try:
        return json.loads((_DIR / "stock_risk_model_v1.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ModelError("Model risiko stok belum tersedia.") from exc


def load() -> None:
    artefak()


def _softmax(skor: list[float]) -> list[float]:
    maks = max(skor)
    exp = [math.exp(nilai - maks) for nilai in skor]
    total = sum(exp)
    return [nilai / total for nilai in exp]


def klasifikasi(req: ForecastRequest) -> list[StockRiskItem]:
    model = artefak()
    bobot = model["model"]
    _, seri, _, _ = features.susun(req)

    nama = {
        kode: data["nama_bahan"]
        for kode, data in forecast_artifacts.artefak()["models"].items()
    }
    hasil = []
    for ing in req.ingredients:
        pemakaian = seri.get(ing.ingredientId, [0.0])[-1]
        fitur = [
            ing.currentStock / ing.minStock if ing.minStock > 0 else 0.0,
            ing.currentStock / ing.criticalStock if ing.criticalStock > 0 else 0.0,
            pemakaian / ing.minStock if ing.minStock > 0 else 0.0,
            0.0,
            float(req.targetDate.weekday()),
        ]
        x = [
            (nilai - mean) / (std if std else 1.0)
            for nilai, mean, std in zip(fitur, bobot["mean"], bobot["std"])
        ]
        skor = [
            sum(x[fitur_idx] * bobot["weights"][fitur_idx][kelas_idx] for fitur_idx in range(len(x)))
            + bobot["bias"][kelas_idx]
            for kelas_idx in range(len(bobot["bias"]))
        ]
        probabilitas = _softmax(skor)
        indeks = max(range(len(probabilitas)), key=probabilitas.__getitem__)
        hasil.append(
            StockRiskItem(
                ingredientId=ing.ingredientId,
                ingredientCode=ing.ingredientCode,
                ingredientName=nama.get(ing.ingredientCode, ing.ingredientCode),
                currentStock=ing.currentStock,
                riskLevel=_LABEL[bobot["labels"][indeks]],
                probability=round(probabilitas[indeks], 4),
                modelVersion=model["version"],
            )
        )
    return hasil
