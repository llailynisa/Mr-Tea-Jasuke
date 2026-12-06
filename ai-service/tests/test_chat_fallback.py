import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.chat import router as chat_router
from app.llm.base import LLMError
from app.llm.gemini import GeminiProvider
from app.llm.ollama import OllamaProvider


class FakeLLM:
    def __init__(self, name, model, jawaban="Jawaban palsu.", error=None):
        self.name = name
        self.model = model
        self.jawaban = jawaban
        self.error = error
        self.calls = 0

    def generate(self, system, history, message):
        self.calls += 1
        if self.error:
            raise self.error
        return self.jawaban


STOK = {
    "stock": [
        {"code": "BHN-01", "name": "Daun Teh", "unit": "gram", "currentStock": 2000,
         "minStock": 800, "criticalStock": 350, "status": "AMAN"}
    ]
}


def client_dengan(providers):
    app = FastAPI()
    app.include_router(chat_router.router)
    app.dependency_overrides[chat_router.get_provider] = lambda: providers
    return TestClient(app)


def tanya(client):
    return client.post("/chat", json={"message": "Stok daun teh tinggal berapa?", "context": STOK})


def gemini(**kw):
    return FakeLLM("GEMINI", "gemini-2.5-flash", **kw)


def ollama(**kw):
    return FakeLLM("OLLAMA", "qwen2.5:1.5b", jawaban="Jawaban Ollama.", **kw)


def test_gemini_gagal_beralih_ke_ollama():
    g, o = gemini(error=LLMError("down")), ollama()
    body = tanya(client_dengan([g, o])).json()
    assert body["answer"] == "Jawaban Ollama."
    assert body["provider"] == "OLLAMA"
    assert body["model"] == "qwen2.5:1.5b"
    assert g.calls == 1 and o.calls == 1


def test_gemini_berhasil_ollama_tidak_dipanggil():
    g, o = gemini(), ollama()
    body = tanya(client_dengan([g, o])).json()
    assert body["provider"] == "GEMINI"
    assert o.calls == 0


def test_semua_provider_gagal_503():
    r = tanya(client_dengan([gemini(error=LLMError("a")), ollama(error=LLMError("b"))]))
    assert r.status_code == 503
    assert r.json()["code"] == "MODEL_UNAVAILABLE"


def test_provider_tunggal_tetap_didukung():
    body = tanya(client_dengan(gemini())).json()
    assert body["provider"] == "GEMINI"


def test_fallback_juga_berlaku_di_jalur_sop(monkeypatch):
    from app.rag.types import Source

    sumber = [Source(doc_id="sop-minuman", title="SOP Minuman", section="Langkah", text="Rebus air 90 derajat.")]
    monkeypatch.setattr("app.chat.service.retrieve", lambda q, k=5: sumber)
    g, o = gemini(error=LLMError("down")), ollama()
    body = client_dengan([g, o]).post("/chat", json={"message": "Cara tutup shift gimana?"}).json()
    assert body["intent"] == "SOP_PANDUAN"
    assert body["provider"] == "OLLAMA"


# --- build_providers: flag dan env ---


def _env(monkeypatch, flag=None, url=None):
    for k, v in {"LLM_FALLBACK_ENABLED": flag, "OLLAMA_BASE_URL": url}.items():
        monkeypatch.delenv(k, raising=False)
        if v is not None:
            monkeypatch.setenv(k, v)


def test_default_hanya_gemini(monkeypatch):
    _env(monkeypatch)
    assert [type(p) for p in chat_router.build_providers()] == [GeminiProvider]


def test_flag_aktif_dan_url_terisi_menambah_ollama(monkeypatch):
    _env(monkeypatch, "true", "https://abc.trycloudflare.com")
    assert [type(p) for p in chat_router.build_providers()] == [GeminiProvider, OllamaProvider]


def test_flag_aktif_tanpa_url_dilewati(monkeypatch):
    _env(monkeypatch, "true", "")
    assert [type(p) for p in chat_router.build_providers()] == [GeminiProvider]


def test_flag_mati_walau_url_ada(monkeypatch):
    _env(monkeypatch, "false", "https://abc.trycloudflare.com")
    assert [type(p) for p in chat_router.build_providers()] == [GeminiProvider]


# --- OllamaProvider ---


class FakeResponse:
    def __init__(self, data, status=200):
        self._data, self.status_code = data, status

    def raise_for_status(self):
        if self.status_code >= 400:
            raise httpx.HTTPStatusError("err", request=None, response=None)

    def json(self):
        return self._data


@pytest.fixture
def post(monkeypatch):
    monkeypatch.setenv("OLLAMA_BASE_URL", "https://abc.trycloudflare.com/")
    monkeypatch.delenv("OLLAMA_MODEL", raising=False)
    rec = {"resp": FakeResponse({"message": {"role": "assistant", "content": "  Halo!  "}})}

    def fake_post(url, json=None, timeout=None):
        rec.update(url=url, json=json, timeout=timeout)
        if isinstance(rec["resp"], Exception):
            raise rec["resp"]
        return rec["resp"]

    monkeypatch.setattr("app.llm.ollama.httpx.post", fake_post)
    return rec


def test_ollama_kirim_payload_dan_rapikan_jawaban(post):
    history = [{"role": "user", "content": "Halo"}, {"role": "assistant", "content": "Hai!"}]
    out = OllamaProvider().generate("SISTEM", history, "Stok?")
    assert out == "Halo!"
    assert post["url"] == "https://abc.trycloudflare.com/api/chat"
    body = post["json"]
    assert body["model"] == "qwen2.5:1.5b"
    assert body["stream"] is False
    assert body["messages"] == [
        {"role": "system", "content": "SISTEM"},
        {"role": "user", "content": "Halo"},
        {"role": "assistant", "content": "Hai!"},
        {"role": "user", "content": "Stok?"},
    ]
    assert post["timeout"]


def test_ollama_model_dari_env(post, monkeypatch):
    monkeypatch.setenv("OLLAMA_MODEL", "qwen2.5:3b")
    p = OllamaProvider()
    assert p.model == "qwen2.5:3b"
    p.generate("S", [], "x")
    assert post["json"]["model"] == "qwen2.5:3b"


@pytest.mark.parametrize(
    "resp",
    [
        httpx.ConnectError("tunnel mati"),
        httpx.ReadTimeout("lambat"),
        FakeResponse({}, status=502),
        FakeResponse({"message": {"content": "   "}}),
        FakeResponse({"unexpected": 1}),
    ],
)
def test_ollama_gagal_jadi_llmerror(post, resp):
    post["resp"] = resp
    with pytest.raises(LLMError):
        OllamaProvider().generate("S", [], "x")


def test_ollama_tanpa_base_url_llmerror(monkeypatch):
    monkeypatch.delenv("OLLAMA_BASE_URL", raising=False)
    with pytest.raises(LLMError):
        OllamaProvider().generate("S", [], "x")
