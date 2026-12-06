# Endpoint `POST /chat` (W14)

Asisten Toko berbasis Gemini. Pemilik: Ferdinand. Branch: `feat/chat-endpoint`.

## Alur

```
Frontend → Express → AI Service (/chat)
```

Frontend hanya mengirim `message` dan `sessionId` ke Express. Express membaca database, menyusun `context` dan `history`, lalu memanggil `/chat`. AI Service tidak mengakses database.

Di dalam `/chat`:

1. Validasi input (Pydantic). Pesan kosong, lebih dari 1000 karakter, atau `history` lebih dari 6 → 422.
2. Intent classifier (`app/intent`, TF-IDF + model linear) memberi label.
3. Rute berdasarkan label:

| Label classifier    | Intent di respons       | Perilaku                                                            |
| ------------------- | ----------------------- | ------------------------------------------------------------------- |
| `di_luar_konteks`   | `null`, `refused: true` | Penolakan sopan, **tanpa LLM**                                      |
| `sop_panduan`       | `SOP_PANDUAN`           | RAG: `retrieve()` → Gemini dengan sitasi; kosong atau tidak ada jawaban → "tidak tahu" (lihat `docs/pengujian-rag.md`) |
| `cek_stok`          | `CEK_STOK`              | Gemini dengan data `context.stock`                                  |
| `omzet_penjualan`   | `OMZET_PENJUALAN`       | Gemini dengan `todayRevenue`, `todayOrders`, `topMenu`              |
| `perkiraan_belanja` | `PERKIRAAN_BELANJA`     | Gemini dengan `context.forecast`                                    |

Jika `context` tidak memuat data yang dibutuhkan intent, jawabannya "data tidak tersedia" dan LLM tidak dipanggil. Angka hanya boleh berasal dari `context`.

## Request

```json
{
  "message": "Stok daun teh tinggal berapa?",
  "sessionId": "sess-abc-123",
  "history": [{ "role": "user", "content": "Halo" }],
  "context": {
    "stock": [
      {
        "code": "BHN-01",
        "name": "Daun Teh",
        "unit": "gram",
        "currentStock": 2000,
        "minStock": 800,
        "criticalStock": 350,
        "status": "AMAN"
      }
    ],
    "todayRevenue": 491000,
    "todayOrders": 62,
    "topMenu": [{ "name": "Teh Ori 3K", "totalQty": 59 }],
    "forecast": {
      "targetDate": "2026-11-15",
      "warnings": [],
      "predictions": []
    }
  }
}
```

Semua field `context` opsional. `history` maksimal 6 giliran.

## Response

```json
{
  "sessionId": "sess-abc-123",
  "answer": "Stok daun teh saat ini: 2000.0 gram.",
  "intent": "CEK_STOK",
  "refused": false,
  "sources": [{ "type": "DATABASE", "title": "Data toko", "section": null }],
  "provider": "GEMINI",
  "model": "gemini-2.5-flash",
  "latencyMs": 4683
}
```

Error LLM (key salah, timeout, jawaban kosong) → HTTP 503:

```json
{
  "code": "MODEL_UNAVAILABLE",
  "detail": "Asisten sedang tidak tersedia, coba lagi nanti."
}
```

Kesalahan tak terduga di dalam `/chat` (classifier, retriever, dll.) → HTTP 500, tanpa membocorkan detail internal:

```json
{
  "code": "INTERNAL_ERROR",
  "detail": "Terjadi kesalahan pada asisten, coba lagi nanti."
}
```

Input tidak valid tetap 422 dengan format default FastAPI (`detail` berupa list); Express yang memetakannya ke pesan ramah.

## Perubahan terhadap kontrak (`backend/docs/openapi`)

- Enum `Intent` jadi 4 nilai: `CEK_STOK`, `OMZET_PENJUALAN`, `PERKIRAAN_BELANJA`, `SOP_PANDUAN`. `MENU_TERLARIS` dihapus; menu terlaris dijawab lewat `OMZET_PENJUALAN` dari `context.topMenu`.
- Field opsional baru `context.forecast`, berbentuk subset hasil `/forecast` (`targetDate`, `warnings`, `predictions`). Express meneruskan hasil forecast terbaru.
- `provider` boleh `null` saat tidak ada LLM yang menjawab (penolakan, "data tidak tersedia", SOP tanpa dokumen).
- Field opsional baru `model` (nama model yang menjawab, mis. `gemini-2.5-flash`), untuk `InferenceLog.modelName`. `null` saat `provider` juga `null`.
- Error baru: 500 `INTERNAL_ERROR` untuk kesalahan tak terduga.
- `inferenceLogId` tidak diisi AI Service; Express yang membuatnya.

## Konfigurasi (environment variable)

| Variabel         | Keterangan                                                                |
| ---------------- | ------------------------------------------------------------------------- |
| `GEMINI_API_KEY` | Wajib. Jangan di-hardcode atau di-commit. Tanpa ini `/chat` menjawab 503. |
| `GEMINI_MODEL`   | Opsional, default `gemini-2.5-flash`.                                     |
| `LLM_FALLBACK_ENABLED` | Opsional, default mati. `true` mengaktifkan fallback Gemini → Ollama. |
| `OLLAMA_BASE_URL` | URL tunnel Ollama (mis. `https://xxx.trycloudflare.com`). Tanpa ini fallback dilewati walau flag aktif. |
| `OLLAMA_MODEL`   | Opsional, default `qwen2.5:1.5b`.                                         |

## Fallback Ollama (T14)

Jika `LLM_FALLBACK_ENABLED=true` dan `OLLAMA_BASE_URL` terisi, `/chat` mencoba Gemini lebih dulu. Hanya bila Gemini gagal (`LLMError`) request diulang ke Ollama (`POST {OLLAMA_BASE_URL}/api/chat`, timeout 30 detik). `provider` dan `model` di response mengikuti yang benar-benar menjawab (`OLLAMA` / `qwen2.5:1.5b`). Jika keduanya gagal → 503 `MODEL_UNAVAILABLE`. Berlaku untuk semua rute yang memanggil LLM, termasuk SOP; penolakan dan "data tidak tersedia" tidak memanggil LLM sama sekali.

Keterbatasan: model 1,5B lebih lemah dalam mengikuti aturan sitasi dan lebih rawan mengarang angka. Prompt tidak diubah. Tunnel (Colab T4 + Cloudflare quick tunnel, bagian Alfian) dibahas di `docs/ollama-colab.md`.

Detail teknis: pemanggilan memakai `api_version="v1beta"` secara eksplisit. Tanpa itu, `HttpOptions(timeout=...)` mengembalikan ke `v1` dan `system_instruction` ditolak dengan error 400. Timeout 20 detik, `temperature` 0,2, `max_output_tokens` 600.

## Struktur kode

```
app/llm/base.py       LLMError
app/llm/gemini.py     GeminiProvider (client dibuat saat request pertama)
app/llm/ollama.py     OllamaProvider (HTTP ke OLLAMA_BASE_URL)
app/chat/schemas.py   skema Pydantic request/response
app/chat/prompts.py   prompt sistem, teks penolakan, penyusun data context
app/chat/service.py   alur intent → rute → jawaban, fallback antar-provider
app/chat/router.py    APIRouter POST /chat, build_providers (flag fallback), get_provider
tests/test_chat.py    tes endpoint dengan provider palsu
```

`main.py` belum ada (area Alfian). Router perlu didaftarkan di sana dengan `app.include_router(router)`.

## Cara menguji

Tes otomatis, tanpa API key:

```bash
cd ai-service
/opt/homebrew/bin/python3.11 -m pytest -q
```

Uji manual dengan Gemini asli lewat Swagger (`/docs`): jalankan app sementara yang hanya mendaftarkan router chat, set `GEMINI_API_KEY` lewat `export`, buka `http://localhost:8000/docs`, lalu **POST /chat → Try it out**.

| Skenario                              | Hasil yang diharapkan                      |
| ------------------------------------- | ------------------------------------------ |
| Stok/omzet dengan `context`           | Dijawab Gemini, angka sesuai `context`     |
| Stok/omzet tanpa `context`            | "Data tidak tersedia", tanpa LLM           |
| Pertanyaan di luar konteks            | `refused: true`, `provider: null`          |
| Pertanyaan SOP                        | Dijawab dari SOP dengan baris `Sumber:`; di luar SOP → "tidak tahu" |
| `message` kosong atau > 1000 karakter | 422                                        |
| Tanpa `GEMINI_API_KEY`                | 503 `MODEL_UNAVAILABLE`                    |

Hasil uji manual 2026-11-29 (Gemini asli, `gemini-2.5-flash`): `CEK_STOK` dijawab 2000 gram sesuai `context`, `latencyMs` sekitar 3,5–4,7 detik. Pertanyaan di luar konteks ditolak dalam beberapa milidetik. Tes otomatis: 21 lulus.

## Dependency baru (`requirements-chat.txt`, file bersama)

`fastapi==0.110.3`, `pydantic==2.12.5`, `google-genai==3.6.1`, `httpx==0.28.1`. Ukuran di runtime belum diukur terhadap batas RAM 512 MB. Alfian perlu me-review karena ikut memengaruhi `/forecast`.

## Belum dikerjakan

- Indeks retrieval final milik Alfian (T10). Sementara dipakai `app/rag/retriever_tfidf.py` dengan antarmuka `retrieve(query: str, k: int) -> list[Source]`.
- Guardrails out-of-context: lihat `docs/guardrails.md` (T11).
- Fallback Gemini → Ollama dan feature flag (T14).
- Handler 422 berbentuk `{code: "VALIDATION_ERROR", detail}` dan validasi `X-Service-Token`, keduanya di `main.py` (Alfian).
- Pembersihan teks: pada jawaban "tidak tersedia" yang berasal dari Gemini, `sources` masih berisi `DATABASE`.
