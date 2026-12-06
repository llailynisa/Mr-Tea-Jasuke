import logging
import os
from functools import lru_cache

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.chat import service
from app.chat.schemas import ChatRequest, ChatResponse
from app.llm.base import LLMError
from app.llm.gemini import GeminiProvider
from app.llm.ollama import OllamaProvider

router = APIRouter()
logger = logging.getLogger(__name__)


def build_providers():
    providers = [GeminiProvider()]
    aktif = os.environ.get("LLM_FALLBACK_ENABLED", "").strip().lower() == "true"
    if aktif and os.environ.get("OLLAMA_BASE_URL", "").strip():
        providers.append(OllamaProvider())
    return providers


@lru_cache(maxsize=1)
def get_provider():
    return build_providers()


@router.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest, provider=Depends(get_provider)):
    try:
        return service.jawab(req, provider)
    except LLMError:
        return JSONResponse(
            status_code=503,
            content={"code": "MODEL_UNAVAILABLE", "detail": "Asisten sedang tidak tersedia, coba lagi nanti."},
        )
    except Exception:
        logger.exception("Kesalahan tak terduga di /chat")
        return JSONResponse(
            status_code=500,
            content={"code": "INTERNAL_ERROR", "detail": "Terjadi kesalahan pada asisten, coba lagi nanti."},
        )
