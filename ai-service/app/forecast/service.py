from app.forecast import artifacts, features
from app.forecast.schemas import (
    ForecastPrediction,
    ForecastRequest,
    ForecastResponse,
    ModelMetric,
    SkippedIngredient,
)


def perkirakan(req: ForecastRequest) -> ForecastResponse:
    rentang, seri, share, warnings = features.susun(req)
    porsi = features.porsi_terakhir(rentang, share)
    memakai_cadangan = len({hari.date for hari in req.history}) < features.MIN_HARI
    cakupan = features.cakupan_per_bahan(req)
    predictions: list[ForecastPrediction] = []
    skipped: list[SkippedIngredient] = []

    for ing in req.ingredients:
        if not memakai_cadangan and cakupan.get(ing.ingredientId, 0) < features.MIN_HARI:
            skipped.append(
                SkippedIngredient(
                    ingredientId=ing.ingredientId,
                    ingredientCode=ing.ingredientCode,
                    reason="INSUFFICIENT_HISTORY",
                )
            )
            warnings.append(
                f"Riwayat {ing.ingredientCode} kurang dari {features.MIN_HARI} hari; bahan dilewati."
            )
            continue

        pred = artifacts.prediksi_bahan(
            ing.ingredientCode,
            seri.get(ing.ingredientId, []),
            req.targetDate,
            porsi,
        )
        if pred is None:
            skipped.append(
                SkippedIngredient(
                    ingredientId=ing.ingredientId,
                    ingredientCode=ing.ingredientCode,
                    reason="MODEL_NOT_FOUND",
                )
            )
            warnings.append(f"Model untuk {ing.ingredientCode} tidak tersedia; bahan dilewati.")
            continue

        data = artifacts.artefak()["models"][ing.ingredientCode]
        qty = round(max(0.0, pred), 2)
        predictions.append(
            ForecastPrediction(
                ingredientId=ing.ingredientId,
                ingredientCode=ing.ingredientCode,
                ingredientName=data["nama_bahan"],
                unit=data["satuan"],
                predictedQty=qty,
                currentStock=ing.currentStock,
                minStock=ing.minStock,
                recommendedRestock=round(max(0.0, qty + ing.minStock - ing.currentStock), 2),
            )
        )

    comparison = [ModelMetric(**item) for item in artifacts.ringkasan_metrik()]
    metrics = comparison[-1]
    return ForecastResponse(
        targetDate=req.targetDate,
        warnings=warnings,
        modelVersion=artifacts.artefak()["version"],
        selectedModel=metrics.name,
        metrics=metrics,
        modelComparison=comparison,
        predictions=predictions,
        skipped=skipped,
    )
