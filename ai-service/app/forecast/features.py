from datetime import date, timedelta

from app.forecast import artifacts
from app.forecast.schemas import ForecastRequest

MIN_HARI = 14
MAKS_HARI = 21


def cakupan_per_bahan(req: ForecastRequest) -> dict[int, int]:
    """Jumlah tanggal berbeda yang memuat pemakaian untuk tiap bahan."""
    tanggal = {ing.ingredientId: set() for ing in req.ingredients}
    for hari in req.history:
        for usage in hari.usage:
            if usage.ingredientId in tanggal:
                tanggal[usage.ingredientId].add(hari.date)
    return {ingredient_id: len(nilai) for ingredient_id, nilai in tanggal.items()}


def _seri_dari_history(req: ForecastRequest):
    hari = sorted(req.history, key=lambda item: item.date)
    tanggal_akhir = hari[-1].date
    tanggal_awal = max(hari[0].date, tanggal_akhir - timedelta(days=MAKS_HARI - 1))

    rentang = []
    cursor = tanggal_awal
    while cursor <= tanggal_akhir:
        rentang.append(cursor)
        cursor += timedelta(days=1)

    per_id: dict[int, dict[date, float]] = {ing.ingredientId: {} for ing in req.ingredients}
    share: dict[date, float | None] = {}
    for item in hari:
        if item.date < tanggal_awal:
            continue
        for usage in item.usage:
            if usage.ingredientId in per_id:
                per_id[usage.ingredientId][item.date] = float(usage.usedStock)
        share[item.date] = item.shopeeShare

    seri = {
        ingredient_id: [nilai.get(tanggal, 0.0) for tanggal in rentang]
        for ingredient_id, nilai in per_id.items()
    }
    return rentang, seri, share


def _seri_cadangan(req: ForecastRequest):
    cadangan = artifacts.riwayat_cadangan()
    hari = sorted(cadangan["days"], key=lambda item: item["date"])
    rentang = [date.fromisoformat(item["date"]) for item in hari]
    seri = {ing.ingredientId: [] for ing in req.ingredients}
    share: dict[date, float | None] = {}
    for item in hari:
        tanggal = date.fromisoformat(item["date"])
        per_kode = {usage["ingredientCode"]: float(usage["usedStock"]) for usage in item["usage"]}
        for ing in req.ingredients:
            seri[ing.ingredientId].append(per_kode.get(ing.ingredientCode, 0.0))
        share[tanggal] = item.get("shopeeShare")
    return rentang, seri, share


def susun(req: ForecastRequest):
    """Kembalikan (rentang, seri per ingredientId, porsi Shopee per tanggal, warnings)."""
    jumlah_hari = len({item.date for item in req.history})
    if jumlah_hari < MIN_HARI:
        rentang, seri, share = _seri_cadangan(req)
        if req.history:
            warnings = [
                f"Riwayat harian kurang dari {MIN_HARI} hari; fitur lag memakai data latih."
            ]
        else:
            warnings = ["Riwayat harian tidak tersedia; fitur lag memakai data latih."]
        return rentang, seri, share, warnings

    rentang, seri, share = _seri_dari_history(req)
    warnings = []
    if req.targetDate > rentang[-1] + timedelta(days=1):
        warnings.append(
            f"Riwayat terakhir {rentang[-1].isoformat()}; perkiraan "
            f"{req.targetDate.isoformat()} memakai data terakhir yang tersedia."
        )
    return rentang, seri, share, warnings


def porsi_terakhir(rentang: list[date], share: dict[date, float | None]) -> float | None:
    for tanggal in reversed(rentang):
        nilai = share.get(tanggal)
        if nilai is not None:
            return float(nilai)
    return None
