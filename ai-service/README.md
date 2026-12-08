# AI Service: Mr. Tea & Jasuke

Service FastAPI untuk fitur AI Capstone Asah 2026 (tim A26-CS164). Dokumen ini membahas **Asisten Toko (`POST /chat`)**. Bagian forecasting (`/forecast`), risiko stok, dan deploy ke Render dilengkapi Alfian.

## Posisi di arsitektur

```
Frontend → Express → AI Service (/chat) → Gemini (utama) → Ollama Qwen2.5 1.5B (fallback)
```

Frontend tidak pernah memanggil AI Service langsung. Express membaca database, menyusun `context` (stok, omzet, menu terlaris, forecast) dan `history`, lalu memanggil `/chat`. AI Service tidak mengakses database dan tidak menyimpan riwayat; Express yang menyimpannya ke `InferenceLog`.

## Cara kerja `/chat`

1. **Validasi** (Pydantic): pesan kosong, lebih dari 1000 karakter, atau `history` lebih dari 6 giliran → 422.
2. **Guardrails awal**: teks tanpa huruf, upaya injeksi prompt, dan sapaan ditangani tanpa LLM.
3. **Intent classifier** (TF-IDF + regresi logistik) memberi satu dari 5 label.
4. **Rute**:

| Intent                                             | Perilaku                                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `sop_panduan`                                      | RAG: ambil bagian SOP (FAISS), jawab dengan sitasi `Sumber:`; tidak ada yang relevan → "tidak tahu"      |
| `cek_stok`, `omzet_penjualan`, `perkiraan_belanja` | LLM menjawab dari data `context` kiriman Express; tanpa data → "data tidak tersedia" tanpa memanggil LLM |
| `di_luar_konteks`                                  | Penolakan sopan tanpa LLM                                                                                |

5. **LLM**: Gemini lebih dulu. Hanya jika Gemini gagal dan fallback diaktifkan, request diulang ke Ollama. Keduanya gagal → 503.

Angka stok, omzet, dan prediksi hanya boleh berasal dari `context`. Jika tidak ada, asisten menjawab bahwa data tidak tersedia.

## Menjalankan di lokal

Butuh Python 3.11 (artefak intent terikat versi scikit-learn, lihat `docs/pengujian-intent.md`).

```bash
cd ai-service
python3.11 -m venv .venv && source .venv/bin/activate
pip install -r requirements-chat.txt pytest uvicorn

export GEMINI_API_KEY=...
```

`app/main.py` (area Alfian) belum mendaftarkan router chat di repo ini. Untuk mencoba lokal, buat file sementara yang **tidak di-commit**:

```python
# dev_app.py
from fastapi import FastAPI
from app.chat.router import router
app = FastAPI()
app.include_router(router)
```

```bash
uvicorn dev_app:app --port 8000      # lalu buka http://localhost:8000/docs
```

Contoh request:

```bash
curl -s localhost:8000/chat -H 'Content-Type: application/json' -d '{
  "message": "Stok daun teh tinggal berapa?",
  "context": {"stock": [{"code": "BHN-01", "name": "Daun Teh", "unit": "gram",
                          "currentStock": 2000, "minStock": 800, "criticalStock": 350, "status": "AMAN"}]}
}'
```

Bentuk lengkap request, response, dan error ada di [`docs/chat-endpoint.md`](docs/chat-endpoint.md).

## Environment variable

| Variabel               | Wajib          | Keterangan                                                        |
| ---------------------- | -------------- | ----------------------------------------------------------------- |
| `GEMINI_API_KEY`       | Ya             | Tanpa ini `/chat` menjawab 503. Dipakai juga untuk embedding SOP. |
| `GEMINI_MODEL`         | Tidak          | Default `gemini-2.5-flash`.                                       |
| `GEMINI_EMBED_MODEL`   | Tidak          | Default `gemini-embedding-2`.                                     |
| `LLM_FALLBACK_ENABLED` | Tidak          | `true` mengaktifkan fallback ke Ollama. Default mati.             |
| `OLLAMA_BASE_URL`      | Untuk fallback | URL tunnel Ollama. Tanpa ini fallback dilewati walau flag aktif.  |
| `OLLAMA_MODEL`         | Tidak          | Default `qwen2.5:1.5b`.                                           |

Semua secret hanya lewat environment variable. Jangan menulis atau meng-commit `.env`.

## Fallback Ollama

Dipakai untuk sesi demo bila Gemini gagal. Ollama berjalan di Colab T4 dan dihubungkan lewat tunnel; panduan setup, hasil uji, dan daftar periksa demo ada di [`docs/ollama-colab.md`](docs/ollama-colab.md). Fallback bersifat _best effort_ (tidak ada jaminan uptime sesi Colab dan tunnel), dan kualitas jawaban SOP dari model 1,5B rendah.

## Struktur kode

```
app/chat/          router, skema, alur intent → rute → jawaban, prompt
app/intent/        intent classifier + artefak intent_clf_v1
app/guardrails/    aturan penolakan out-of-context
app/llm/           GeminiProvider, OllamaProvider
app/rag/           chunking SOP, retriever FAISS (+ TF-IDF), prompt jawaban bersitasi
data/sop/          dokumen SOP sumber RAG (9 dokumen)
data/intent_corpus/ korpus intent dan soal uji SOP
notebooks/         eksperimen intent classifier
scripts/           build_rag_index.py, ukur_ram_chat.py
tests/             pytest
```

## Pengujian

```bash
pytest -q
```

Tes memakai provider palsu, jadi tidak butuh API key. Saat ini **89 tes lulus**: endpoint `/chat`, intent classifier, guardrails (12 skenario di luar konteks, sapaan, input kosong), jawaban RAG bersitasi, retriever FAISS, dan fallback Ollama.

| Hasil uji                                                                        | Dokumen                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Intent classifier: F1-macro 0,887 (CV 5-fold), 0,901 (holdout)                   | [`docs/pengujian-intent.md`](docs/pengujian-intent.md) |
| Guardrails dan kalibrasi ambang confidence 0,45                                  | [`docs/guardrails.md`](docs/guardrails.md)             |
| RAG SOP: 22 dari 26 soal terjawab bersitasi, 4 soal "tidak tahu" tidak mengarang | [`docs/pengujian-rag.md`](docs/pengujian-rag.md)       |
| Fallback Ollama lewat tunnel Colab                                               | [`docs/ollama-colab.md`](docs/ollama-colab.md)         |

Dokumen pengujian adalah catatan per tanggal uji; angka di dalamnya bisa tertinggal dari kode terbaru.

## Memori (batas Render 512 MB)

RAM 512 MB dipakai bersama `/forecast`. Pengukuran service chat di container Linux dengan batas `--memory=512m` (2026-12-08, Python 3.11-slim, aarch64, `scripts/ukur_ram_chat.py`):

| Tahap                                                        | RSS      |
| ------------------------------------------------------------ | -------- |
| Setelah import (FastAPI, scikit-learn, FAISS, google-genai)  | ≈ 119 MB |
| + intent classifier + indeks FAISS dimuat                    | ≈ 149 MB |
| + request SOP yang jatuh ke TF-IDF, lalu 40 request tambahan | ≈ 177 MB |
| `cgroup memory.peak` (termasuk page cache)                   | ≈ 234 MB |

Tidak ada OOM pada batas 512 MB. Yang **tidak** tercakup: overhead Uvicorn, komponen `/forecast`, dan panggilan embedding Gemini yang berhasil (jalur TF-IDF sengaja dipaksa sebagai kasus terberat). Angka final tetap harus dikonfirmasi dari grafik Memory di dashboard Render setelah deploy bersama `/forecast`.
