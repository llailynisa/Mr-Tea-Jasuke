from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI

from app.chat.router import router as chat_router
from app.core.auth import UnauthorizedError, unauthorized_handler, verify_token
from app.forecast import artifacts as forecast_artifacts
from app.forecast.router import router as forecast_router
from app.intent import classifier
from app.risk import service as risk_service
from app.risk.router import router as risk_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    classifier.load()
    forecast_artifacts.load()
    risk_service.load()
    yield


app = FastAPI(title="AI Service Mr. Tea & Jasuke", lifespan=lifespan)
app.add_exception_handler(UnauthorizedError, unauthorized_handler)
app.include_router(chat_router, dependencies=[Depends(verify_token)])
app.include_router(forecast_router, dependencies=[Depends(verify_token)])
app.include_router(risk_router, dependencies=[Depends(verify_token)])


@app.get("/health")
def health():
    return {"status": "ok"}
