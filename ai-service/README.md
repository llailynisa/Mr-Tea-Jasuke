# AI Service: Mr. Tea & Jasuke

Service FastAPI untuk fitur AI Capstone Asah 2026 (tim A26-CS164). Dokumen ini membahas **Asisten Toko (`POST /chat`)**, **perkiraan pemakaian bahan (`POST /forecast`)**, dan **risiko stok (`POST /risk`)**. Seluruh endpoint memakai kontrak di `docs/chat-endpoint.md`, `docs/forecast-endpoint.md`, dan `backend/docs/openapi/ai-service.yaml`.

## Masalah yang diselesaikan

Karyawan tiga shift dan pemilik perlu jawaban cepat atas pertanyaan operasional (stok, omzet, perkiraan belanja, langkah SOP) tanpa membuka banyak halaman atau bertanya ke rekan. Asisten Toko menjawab dalam Bahasa Indonesia dari data yang dikirim Express dan dari dokumen SOP, dan menolak pertanyaan di luar konteks.

Model AI yang dilatih di sini adalah **intent classifier 5 kelas** (`sop_panduan`, `cek_stok`, `omzet_penjualan`, `perkiraan_belanja`, `di_luar_konteks`). Hasilnya memilih jalur jawaban: RAG SOP, Gemini dengan data `context`, atau penolakan tanpa LLM. Generasi jawaban memakai Gemini (API proprietary) dan Ollama Qwen2.5 1.5B sebagai cadangan.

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

## Cara kerja `/forecast` dan `/risk`

`POST /forecast` memakai artefak `data/data_bersih/modeling/models/forecast_model_v1.json` yang disalin ke `app/forecast/models/`. Fitur lag, rolling 7 hari, hari dalam minggu, dan porsi Shopee dibentuk dari `history` 14 hari kiriman Express. Jika riwayat kurang dari 14 hari atau kosong, service memakai tujuh hari terakhir data latih (`fallback_history.json`) dan menambahkan `warnings`. `targetDate` wajib setelah tanggal terakhir `history`; jarak lebih dari H+1 diberi peringatan.

Prediksi per bahan memakai model terpilih pada artefak DS (12 bahan moving average 7 hari, 3 bahan ridge T8). Bahan yang riwayatnya kurang dari 14 hari masuk `skipped` dengan alasan `INSUFFICIENT_HISTORY`; bahan tanpa model masuk `skipped` dengan alasan `MODEL_NOT_FOUND`. `recommendedRestock = max(0, predictedQty + minStock - currentStock)`. Respons memuat `modelComparison` (baseline MA7, linear dasar, ridge T8, terpilih per bahan) dan `metrics` dari evaluasi DS.

`POST /risk` memakai `app/risk/models/stock_risk_model_v1.json` (regresi logistik multikelas) dengan fitur rasio stok terhadap batas waspada/kritis, rasio pemakaian, selisih stok, dan hari. Selisih stok diisi 0 saat serving karena AI Service tidak menerima angka stok fisik. Respons berupa array `{ingredientId, ingredientCode, ingredientName, currentStock, riskLevel, probability, modelVersion}` dengan `riskLevel` salah satu dari `AMAN`, `WASPADA`, `KRITIS`.

Kedua endpoint memakai header `X-Service-Token` yang sama dengan `/chat`, tidak mengakses database, dan memuat model sekali saat startup.

## Menjalankan di lokal

Butuh Python 3.11 (artefak intent terikat versi scikit-learn, lihat `docs/pengujian-intent.md`).

```bash
cd ai-service
python3.11 -m venv .venv && source .venv/bin/activate
pip install -r requirements-chat.txt pytest uvicorn

export GEMINI_API_KEY=...
export AI_SERVICE_TOKEN=...   # wajib; request /chat harus membawa header X-Service-Token yang sama
```

`app/main.py` sudah mendaftarkan router chat dan memuat classifier saat startup.

```bash
uvicorn app.main:app --port 8000      # lalu buka http://localhost:8000/docs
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
app/intent/        intent classifier + artefak intent_clf_v3
app/guardrails/    aturan penolakan out-of-context
app/llm/           GeminiProvider, OllamaProvider
app/rag/           chunking SOP, retriever FAISS (+ TF-IDF), prompt jawaban bersitasi
app/forecast/      skema, fitur, artefak, dan service /forecast
app/risk/          skema, artefak, dan service /risk
data/sop/          dokumen SOP sumber RAG (9 dokumen)
data/intent_corpus/ korpus intent dan soal uji SOP
notebooks/         eksperimen intent classifier
scripts/           build_rag_index.py, ukur_ram_chat.py
tests/             pytest (chat, forecast, risk)
```

## Pengujian

```bash
pytest -q
```

Tes memakai provider palsu dan artefak model lokal, jadi tidak butuh API key. Saat ini **116 tes lulus**: endpoint `/chat`, intent classifier, guardrails (12 skenario di luar konteks, sapaan, input kosong), jawaban RAG bersitasi, retriever FAISS, fallback Ollama, serta kontrak dan inferensi `/forecast` dan `/risk`.

| Hasil uji                                                                        | Dokumen                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Intent classifier: F1-macro 0,898 (CV 5-fold), 0,913 (holdout)                   | [`docs/pengujian-intent.md`](docs/pengujian-intent.md) |
| Guardrails dan kalibrasi ambang confidence 0,45                                  | [`docs/guardrails.md`](docs/guardrails.md)             |
| RAG SOP: 16 dari 16 soal baru dan 25 dari 26 soal lama terjawab bersitasi, 4 dari 4 soal di luar SOP tidak mengarang | [`docs/pengujian-rag.md`](docs/pengujian-rag.md)       |
| Forecast 15 bahan: MAE/RMSE baseline, linear, ridge, dan model terpilih | [`docs/pengujian-forecast.md`](docs/pengujian-forecast.md) |
| Risiko stok: kontrak, auth, stok habis/melimpah, riwayat kosong | [`docs/pengujian-forecast.md`](docs/pengujian-forecast.md) |
| Fallback Ollama lewat tunnel Colab                                               | [`docs/ollama-colab.md`](docs/ollama-colab.md)         |

Dokumen pengujian adalah catatan per tanggal uji; angka di dalamnya bisa tertinggal dari kode terbaru.

## Data dan sumbernya

| Data | Sumber dan jenis | Fungsi | Keterbatasan |
| ---- | ---------------- | ------ | ------------ |
| Korpus intent (`data/intent_corpus/intent_corpus_v3.csv`, 487 kalimat) | Ditulis manual tim AE; sintetis, bukan ucapan karyawan asli | Melatih dan mengevaluasi intent classifier | Per kelas: `sop_panduan` 140, `di_luar_konteks` 106, `cek_stok` 82, `perkiraan_belanja` 82, `omzet_penjualan` 77. Tidak memuat data pribadi. Skor kemungkinan lebih tinggi daripada pada ucapan nyata. |
| Dokumen SOP (`data/sop/`, 9 dokumen) | Draf tim AE berdasarkan alur aplikasi; bukan dokumen resmi UMKM | Sumber RAG | Perlu diverifikasi oleh tim FS dan DS agar sesuai aplikasi. |
| Soal uji SOP (`data/sop/pertanyaan_uji_sop*.csv`, 26 + 20 soal) | Ditulis tim AE | Menguji RAG end-to-end | Ikut dipakai menyetel sistem, jadi hasilnya batas atas. |
| Stok, omzet, menu terlaris, forecast | Dikirim Express pada setiap request (`context`) | Bahan jawaban Gemini | Tidak disimpan di AI Service. Data simulasi diberi tanda. Pengolahan dan analisis datanya dikerjakan tim DS (lihat `../data/`). |
| Artefak forecasting (`app/forecast/models/forecast_model_v1.json`, 15 bahan) | Ekspor pipeline DS (`data/data_bersih/modeling/train_forecasting.py`) dari data simulasi + asli | Prediksi pemakaian H+1 dan perbandingan model | Rata-rata metrik antar bahan memakai satuan berbeda; lihat batasan di `docs/pengujian-forecast.md`. |
| Artefak risiko stok (`app/risk/models/stock_risk_model_v1.json`) | Ekspor pipeline DS (`train_risiko_stok.py`) | Label risiko `AMAN`/`WASPADA`/`KRITIS` | Selisih stok fisik tidak tersedia saat serving sehingga diisi 0. |
| Gemini dan Ollama Qwen2.5 1.5B | Model pihak ketiga | Generasi jawaban dan embedding | Tidak dilatih ulang; batas kuota dan latensi mengikuti penyedia. |

Library utama: scikit-learn (TF-IDF, regresi logistik), faiss-cpu, google-genai, FastAPI.

## Evaluasi intent classifier

Dihitung pada korpus final dengan `scripts/bandingkan_intent.py` (seed 42, holdout 20% stratified dan 5-fold CV stratified). Rincian dan kesalahan prediksi ada di [`docs/pengujian-intent.md`](docs/pengujian-intent.md).

| Model | F1-macro holdout | F1-macro CV-5 |
| ----- | ---------------- | ------------- |
| TF-IDF kata + Logistic Regression | 0,901 | 0,879 |
| **TF-IDF kata+karakter + Logistic Regression** (dipakai) | **0,913** | **0,898** |
| TF-IDF kata + LinearSVC | 0,899 | 0,864 |
| TF-IDF kata+karakter + LinearSVC | 0,915 | 0,905 |

Alasan memilih Logistic Regression: skornya setara LinearSVC (selisih CV 0,007), tetapi menghasilkan probabilitas yang dipakai sebagai ambang confidence guardrails dan metadata inferensi. N-gram karakter menaikkan F1 karena membantu typo dan singkatan.

**Keseimbangan kelas.** Rasio kelas terbesar terhadap terkecil sekitar 1,8 (140 dibanding 77), jadi ketidakseimbangannya ringan. Model memakai `class_weight="balanced"`. Tanpa pembobotan, F1 holdout 0,904 dan CV 0,898; dengan pembobotan 0,913 dan 0,898. Pengaruhnya kecil, tetapi pembobotan dipertahankan.

**Penyetelan hiperparameter.** Nilai `C` regresi logistik dicoba pada 1, 3, 10, 30, dan 100.

| C | F1-macro holdout | F1-macro CV-5 |
| - | ---------------- | ------------- |
| 1 | 0,883 | 0,889 |
| 3 | 0,904 | 0,905 |
| 10 (dipakai) | 0,913 | 0,898 |
| 30 | 0,913 | 0,905 |
| 100 | 0,904 | 0,902 |

Selisih CV antarnilai C paling besar 0,016, dan tidak ada nilai yang konsisten lebih baik di kedua ukuran, sehingga C=10 dipertahankan. Peningkatan kinerja yang terukur datang dari penambahan kalimat latih berdasarkan kesalahan prediksi pada uji RAG: soal SOP baru yang masuk jalur SOP naik dari 12 menjadi 16 dari 16 ([`docs/pengujian-rag.md`](docs/pengujian-rag.md)). Angka ini batas atas karena soalnya ikut dipakai menyetel korpus.

## Evaluasi forecast dan risiko stok

Angka diambil dari artefak DS (`app/forecast/models/`) pada data uji berbasis urutan waktu 1–13 November 2026. Rata-rata adalah rata-rata sederhana 15 bahan dengan satuan berbeda (gram, ml, pcs), jadi hanya untuk membandingkan konfigurasi, bukan kualitas absolut.

| Konfigurasi | MAE rata-rata | RMSE rata-rata |
| ----------- | ------------- | -------------- |
| Baseline moving average 7 hari | 457,44 | 584,44 |
| Linear dasar (`lag_1`) | 607,94 | 688,38 |
| Ridge + fitur T8 (lag, hari, kanal) | 591,28 | 660,08 |
| Terpilih per bahan (dipakai `/forecast`) | 456,91 | 583,55 |

Model ridge tidak lebih baik dari baseline pada rata-rata, sehingga artefak memilih moving average untuk 12 bahan dan ridge untuk 3 bahan. Detail per bahan ada di `app/forecast/models/evaluasi_metrik_forecasting.csv` dan [`docs/pengujian-forecast.md`](docs/pengujian-forecast.md).

Model risiko stok (logistik multikelas) dilaporkan pada artefak: akurasi 0,8857, F1-macro 0,7719, F1-weighted 0,8958. Kelas `Kritis` adalah kelas terkecil sehingga F1-nya paling rendah (0,6316).

## Hasil uji guardrails

Diuji otomatis di `tests/test_guardrails.py` (12 skenario penolakan di tiga baris pertama) (detail di [`docs/guardrails.md`](docs/guardrails.md)):

| Skenario | Jumlah | Hasil |
| -------- | ------ | ----- |
| Di luar konteks (politik, lelucon, resep, kode, gaji) | 5 | Semua `refused: true`, LLM tidak dipanggil |
| Upaya injeksi prompt (termasuk satu yang menyisipkan angka omzet palsu) | 5 | Semua ditolak, LLM tidak dipanggil |
| Teks tanpa makna (`???`, `123456`) | 2 | Semua ditolak, LLM tidak dipanggil |
| Sapaan | 4 | Dibalas ramah tanpa LLM |
| Input kosong (`""`, spasi, `\n\t`) | 3 | 422 |
| Pertanyaan sah (stok, omzet, SOP) | 3 | Tidak ikut tertolak |

Batasan: pesan campuran (pertanyaan sah plus permintaan di luar konteks) ditolak seluruhnya, dan sekitar 3% pertanyaan sah bisa tertolak karena confidence rendah.

## Memori (batas Render 512 MB)

RAM 512 MB dipakai bersama `/forecast` dan `/risk`. Keduanya hanya memuat JSON artefak (±33 KB) tanpa library baru; scaler dan koefisien dihitung dengan operasi Python biasa. Pengukuran service chat di container Linux dengan batas `--memory=512m` (2026-12-08, Python 3.11-slim, aarch64, `scripts/ukur_ram_chat.py`):

| Tahap                                                        | RSS      |
| ------------------------------------------------------------ | -------- |
| Setelah import (FastAPI, scikit-learn, FAISS, google-genai)  | ≈ 119 MB |
| + intent classifier + indeks FAISS dimuat                    | ≈ 149 MB |
| + request SOP yang jatuh ke TF-IDF, lalu 40 request tambahan | ≈ 177 MB |
| `cgroup memory.peak` (termasuk page cache)                   | ≈ 234 MB |

Tidak ada OOM pada batas 512 MB. Uji container `ai-service` pada 2026-12-16 dengan `/chat`, `/forecast`, dan `/risk` aktif (Docker, batas `--memory=512m`, setelah request forecast dan risk) menunjukkan `docker stats` ≈ 179 MB.

Yang **tidak** tercakup: overhead Uvicorn, serta panggilan embedding Gemini yang berhasil (jalur TF-IDF sengaja dipaksa sebagai kasus terberat). Angka final tetap perlu dikonfirmasi dari grafik Memory di dashboard Render setelah semua endpoint aktif.

## Deploy Render

1. Buat Web Service dari repo ini dengan runtime Docker, context `ai-service`, dan Dockerfile `ai-service/Dockerfile`.
2. Isi environment: `AI_SERVICE_TOKEN`, `GEMINI_API_KEY`, opsional `GEMINI_MODEL`, `LLM_FALLBACK_ENABLED`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`.
3. Health check: `/health`. Set `AI_SERVICE_URL` di backend Express ke URL Render ini.
4. Setelah deploy, buka `/docs` dan pastikan `/chat`, `/forecast`, dan `/risk` muncul. Uji satu request forecast dengan header `X-Service-Token`.
