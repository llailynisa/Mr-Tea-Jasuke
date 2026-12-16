import logging

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.forecast import artifacts, service
from app.forecast.schemas import ForecastRequest, ForecastResponse

router = APIRouter(tags=["Forecast"])
logger = logging.getLogger(__name__)


@router.post("/forecast", response_model=ForecastResponse)
def forecast(req: ForecastRequest):
    try:
        return service.perkirakan(req)
    except artifacts.ModelError:
        return JSONResponse(
            status_code=503,
            content={"code": "MODEL_UNAVAILABLE", "detail": "Model perkiraan belum tersedia."},
        )
    except Exception:
        logger.exception("Kesalahan tak terduga di /forecast")
        return JSONResponse(
            status_code=500,
            content={"code": "INTERNAL_ERROR", "detail": "Terjadi kesalahan saat membuat perkiraan."},
        )
