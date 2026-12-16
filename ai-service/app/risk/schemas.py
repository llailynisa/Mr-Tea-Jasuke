from typing import Literal

from pydantic import BaseModel, Field


class StockRiskItem(BaseModel):
    ingredientId: int
    ingredientCode: str
    ingredientName: str
    currentStock: float
    riskLevel: Literal["AMAN", "WASPADA", "KRITIS"]
    probability: float = Field(ge=0, le=1)
    modelVersion: str
