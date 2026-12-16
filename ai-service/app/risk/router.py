import logging

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.forecast.schemas import ForecastRequest
from app.risk import service
from app.risk.schemas import StockRiskItem

router = APIRouter(tags=["Risk"])
logger = logging.getLogger(__name__)


@router.post("/risk", response_model=list[StockRiskItem])
def risk(req: ForecastRequest):
    try:
        return service.klasifikasi(req)
    except service.ModelError:
        return JSONResponse(
            status_code=503,
            content={"code": "MODEL_UNAVAILABLE", "detail": "Model risiko stok belum tersedia."},
        )
    except Exception:
        logger.exception("Kesalahan tak terduga di /risk")
        return JSONResponse(
            status_code=500,
            content={"code": "INTERNAL_ERROR", "detail": "Terjadi kesalahan saat memprediksi risiko stok."},
        )
