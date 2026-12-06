import os

import httpx

from app.llm.base import LLMError

_TIMEOUT_S = 30


class OllamaProvider:
    name = "OLLAMA"

    @property
    def model(self) -> str:
        return os.environ.get("OLLAMA_MODEL", "qwen2.5:1.5b")

    def generate(self, system: str, history: list[dict], message: str) -> str:
        base = os.environ.get("OLLAMA_BASE_URL", "").strip().rstrip("/")
        if not base:
            raise LLMError("OLLAMA_BASE_URL belum diset")

        messages = [{"role": "system", "content": system}, *history, {"role": "user", "content": message}]
        try:
            resp = httpx.post(
                f"{base}/api/chat",
                json={
                    "model": self.model,
                    "messages": messages,
                    "stream": False,
                    "options": {"temperature": 0.2, "num_predict": 600},
                },
                timeout=_TIMEOUT_S,
            )
            resp.raise_for_status()
            text = resp.json()["message"]["content"]
        except Exception as e:
            raise LLMError(f"Ollama gagal: {type(e).__name__}") from e
        if not text or not text.strip():
            raise LLMError("Ollama mengembalikan jawaban kosong")
        return text.strip()
