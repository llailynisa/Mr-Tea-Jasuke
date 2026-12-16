from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator


class IngredientInput(BaseModel):
    ingredientId: int = Field(gt=0)
    ingredientCode: str = Field(min_length=1)
    currentStock: float = Field(ge=0)
    minStock: float = Field(ge=0)
    criticalStock: float = Field(ge=0)


class HistoryUsage(BaseModel):
    ingredientId: int = Field(gt=0)
    usedStock: float = Field(ge=0)


class HistoryDay(BaseModel):
    date: date
    usage: list[HistoryUsage] = Field(default_factory=list)
    shopeeShare: Optional[float] = Field(default=None, ge=0, le=1)


class ForecastRequest(BaseModel):
    targetDate: date
    ingredients: list[IngredientInput] = Field(min_length=1)
    history: list[HistoryDay] = Field(default_factory=list)

    @model_validator(mode="after")
    def _target_setelah_riwayat(self):
        if self.history:
            terakhir = max(hari.date for hari in self.history)
            if self.targetDate <= terakhir:
                raise ValueError("targetDate harus setelah tanggal terakhir history")
        return self


class ModelMetric(BaseModel):
    name: str
    type: Literal["BASELINE", "MODEL"]
    features: list[str] = Field(default_factory=list)
    mae: float
    rmse: float


class ForecastPrediction(BaseModel):
    ingredientId: int
    ingredientCode: str
    ingredientName: str
    unit: str
    predictedQty: float
    currentStock: float
    minStock: float
    recommendedRestock: float


class SkippedIngredient(BaseModel):
    ingredientId: int
    ingredientCode: str
    reason: Literal["INSUFFICIENT_HISTORY", "MODEL_NOT_FOUND"]


class ForecastResponse(BaseModel):
    targetDate: date
    warnings: list[str] = Field(default_factory=list)
    modelVersion: str
    selectedModel: str
    metrics: ModelMetric
    modelComparison: list[ModelMetric] = Field(default_factory=list)
    predictions: list[ForecastPrediction] = Field(default_factory=list)
    skipped: list[SkippedIngredient] = Field(default_factory=list)
