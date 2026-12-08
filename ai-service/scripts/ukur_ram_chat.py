"""Ukur memori service chat langkah demi langkah (Linux, batas 512 MB seperti Render).

Cara pakai (dari folder ai-service/), butuh Docker:

    mkdir -p /tmp/ai-pkgs && docker run --rm -v "$PWD":/srv/ai:ro -v /tmp/ai-pkgs:/pkgs python:3.11-slim \
        pip install -q --target /pkgs -r /srv/ai/requirements-chat.txt uvicorn
    docker run --rm --memory=512m --memory-swap=512m \
        -v "$PWD":/srv/ai:ro -v /tmp/ai-pkgs:/pkgs:ro \
        -e PYTHONPATH=/pkgs:/srv/ai -w /srv/ai python:3.11-slim python scripts/ukur_ram_chat.py

LLM diganti palsu dan GEMINI_API_KEY dipalsukan, jadi embedding gagal dan jalur TF-IDF ikut termuat
(kasus terberat). Panggilan Gemini yang berhasil tidak diukur.
"""
import os, resource, sys, time

os.environ["GEMINI_API_KEY"] = "kunci-palsu"      # embedding gagal -> jalur fallback TF-IDF ikut termuat
os.environ["LLM_FALLBACK_ENABLED"] = "false"


def rss_mb():
    for line in open("/proc/self/status"):
        if line.startswith("VmRSS"):
            return int(line.split()[1]) / 1024


def peak_mb():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


def cg(name):
    for p in (f"/sys/fs/cgroup/{name}",):
        try:
            return int(open(p).read()) / 1024 / 1024
        except Exception:
            return None


def catat(label):
    print(f"{label:<52} RSS={rss_mb():7.1f} MB  puncak={peak_mb():7.1f} MB", flush=True)


catat("0. interpreter kosong")

from fastapi import FastAPI                      # noqa: E402
from fastapi.testclient import TestClient        # noqa: E402

catat("1. fastapi + testclient")

from app.chat import router as chat_router      # noqa: E402

catat("2. import app.chat.router (sklearn, faiss, genai terimpor)")

from app.intent import classifier                # noqa: E402

classifier.load()
catat("3. intent classifier dimuat")

from app.rag import retriever_faiss              # noqa: E402

ok = retriever_faiss._load()
catat(f"4. indeks FAISS dimuat (ok={ok is not None})")


class FakeLLM:
    name, model = "GEMINI", "gemini-fake"

    def generate(self, system, history, message):
        return "Jawaban palsu."


app = FastAPI()
app.include_router(chat_router.router)
app.dependency_overrides[chat_router.get_provider] = lambda: FakeLLM()
client = TestClient(app)
STOK = {"stock": [{"code": "BHN-01", "name": "Daun Teh", "unit": "gram", "currentStock": 2000,
                   "minStock": 800, "criticalStock": 350, "status": "AMAN"}]}


def tanya(msg, ctx=None):
    body = {"message": msg}
    if ctx:
        body["context"] = ctx
    t = time.perf_counter()
    r = client.post("/chat", json=body).json()
    return r.get("intent"), r.get("provider"), int((time.perf_counter() - t) * 1000)


print(tanya("Stok daun teh tinggal berapa?", STOK)); catat("5. request CEK_STOK")
print(tanya("Siapa presiden Indonesia?"));            catat("6. request di luar konteks")
print(tanya("Cara tutup shift gimana?"));              catat("7. request SOP (embedding gagal -> TF-IDF dibangun)")
for i in range(20):
    tanya("Stok daun teh tinggal berapa?", STOK)
    tanya("Cara buka shift gimana?")
catat("8. setelah 40 request tambahan")

print()
print(f"RSS akhir      : {rss_mb():.1f} MB")
print(f"Puncak proses  : {peak_mb():.1f} MB")
print(f"cgroup memory.peak   : {cg('memory.peak')} MB")
print(f"cgroup memory.current: {cg('memory.current')} MB")
