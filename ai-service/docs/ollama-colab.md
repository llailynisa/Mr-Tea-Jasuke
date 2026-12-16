# Ollama di Colab T4 + Cloudflare quick tunnel (T14)

Panduan setup fallback `/chat` untuk sesi demo. Sel Colab di bawah sudah dicoba pada 2026-12-08 (Colab T4, `qwen2.5:1.5b`). Tunnel adalah bagian Alfian; dokumen ini menjelaskan apa yang `/chat` butuhkan dan apa yang ditemukan saat uji.

Yang dibutuhkan `/chat`: sebuah URL HTTPS yang meneruskan ke Ollama (`:11434`), diisi di `OLLAMA_BASE_URL`, plus `LLM_FALLBACK_ENABLED=true`. Perilaku fallback dijelaskan di `docs/chat-endpoint.md`.

## 1. Sel Colab (Runtime → Change runtime type → T4 GPU)

Sel 1: install Ollama dan tarik model.

```python
# pciutils/lshw dibutuhkan installer agar GPU terdeteksi; tanpa ini Ollama bisa jalan di CPU
!apt-get install -y zstd pciutils lshw > /dev/null
!curl -fsSL https://ollama.com/install.sh | sh
import subprocess, time
subprocess.Popen(["ollama", "serve"]); time.sleep(5)
!ollama pull qwen2.5:1.5b
!ollama run qwen2.5:1.5b "Halo"
!ollama ps
```

Pastikan kolom `PROCESSOR` di `ollama ps` bertuliskan `100% GPU`. Jika `CPU`, latensi tidak lebih baik dari laptop: cek ulang apakah output install memuat `NVIDIA GPU installed`.

Sel 2: buka quick tunnel (tanpa akun). Log ditulis ke file agar pipe tidak penuh, dan percobaan diulang karena bisa kena 429 (lihat Pemecahan masalah).

```python
!wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O cloudflared && chmod +x cloudflared
import re
url = None
for attempt in range(6):
    !pkill cloudflared
    log = open("cf.log", "w")
    subprocess.Popen(["./cloudflared", "tunnel", "--url", "http://localhost:11434",
                      "--http-host-header", "localhost:11434"], stderr=log)
    for _ in range(20):
        m = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", open("cf.log").read())
        if m:
            url = m.group(0); break
        time.sleep(1)
    if url: break
    print(f"percobaan {attempt+1} gagal:", open("cf.log").read().strip().splitlines()[-1])
    time.sleep(40)
print(url or "tetap gagal")
```

`--http-host-header localhost:11434` dipakai karena Ollama bisa menolak request dengan header `Host` asing. Biarkan notebook tetap terbuka dan jangan menjalankan ulang sel 2 setelah URL didapat.

### Alternatif: tunnel ngrok (T14)

Jika Cloudflare kena 429, ngrok bisa dipakai. Authtoken hanya disimpan di Colab, jangan di repo.

```python
!pip install -q pyngrok
from pyngrok import ngrok
ngrok.set_auth_token("<AUTHTOKEN_NGROK>")
tunnel = ngrok.connect(11434, "http", host_header="localhost:11434")
print(tunnel.public_url)
```

Isi `OLLAMA_BASE_URL` dengan URL `https://...ngrok-free.app` (tanpa garis miring di akhir) dan set `LLM_FALLBACK_ENABLED=true`. Uji dengan `curl` seperti bagian 2. Tunnel ngrok gratis dapat berubah URL setiap kali dijalankan ulang, jadi perbarui environment Render sebelum demo.

## 2. Cek cepat dari laptop

```bash
curl -s "$OLLAMA_BASE_URL/api/chat" -d '{"model":"qwen2.5:1.5b","stream":false,"messages":[{"role":"user","content":"Halo, jawab singkat dalam Bahasa Indonesia."}]}'
```

Hasil uji: HTTP 200 dalam sekitar 1,2 detik, jawaban berbahasa Indonesia.

## 3. Uji `/chat` seperti Express

Jalankan app sementara yang hanya mendaftarkan router chat (jangan di-commit; `main.py` milik Alfian):

```python
# dev_app.py
from fastapi import FastAPI
from app.chat.router import router
app = FastAPI()
app.include_router(router)
```

```bash
cd ai-service
export LLM_FALLBACK_ENABLED=true OLLAMA_BASE_URL=https://xxxx.trycloudflare.com
export GEMINI_API_KEY=salah        # sengaja salah agar Gemini gagal dan fallback terpaksa dipakai
uvicorn dev_app:app --port 8000
```

| Skenario | Hasil uji 2026-12-08 |
|---|---|
| `CEK_STOK` dengan `context`, Gemini gagal | `provider: OLLAMA`, `model: qwen2.5:1.5b`, angka sesuai `context` (2000 gram) |
| Tanpa `context` | "Data tidak tersedia", tanpa LLM (`provider: null`) |
| Pertanyaan SOP | Fallback jalan, **tetapi kualitas jawaban rendah** (lihat Keterbatasan) |
| Gemini gagal dan Ollama tidak terjangkau | 503 `MODEL_UNAVAILABLE` |

Belum diuji: Gemini dengan key asli (harus `provider: GEMINI` dan tidak ada request baru ke Colab), serta omzet dan forecast dengan banyak item.

## 4. Env di Render (menjelang demo)

Deploy AI Service dan env-nya dipegang Alfian. Setelah PR fallback ter-merge, isi di Render → service AI → Environment:

| Variabel | Nilai |
|---|---|
| `LLM_FALLBACK_ENABLED` | `true` |
| `OLLAMA_BASE_URL` | URL tunnel saat ini, tanpa garis miring di akhir |
| `OLLAMA_MODEL` | Tidak perlu diisi (default `qwen2.5:1.5b`) |

Simpan memicu restart service; tunggu cold start sebelum menguji. URL tunnel hanya ditaruh di environment Render, jangan di repo, PR, atau dokumen: siapa pun yang punya URL bisa memakai Ollama di Colab.

## Daftar periksa demo

1. Colab T4 menyala, `ollama ps` menunjukkan `100% GPU`, tunnel aktif.
2. Kirim satu pertanyaan ke Ollama agar model hangat. Ollama membongkar model dari GPU setelah sekitar 5 menit tanpa request, sehingga panggilan berikutnya lebih lambat.
3. `OLLAMA_BASE_URL` di Render sama dengan URL tunnel yang aktif.
4. Timeout Express ke `/chat` sekitar 60 detik (Gemini maks. 20 detik + Ollama maks. 30 detik).
5. Jangan restart tunnel di tengah sesi: URL berubah dan env Render harus diperbarui lagi.

## Pemecahan masalah

- **`quick tunnel provisioning failed with status 429`**: Cloudflare membatasi pembuatan quick tunnel, dan Colab memakai IP bersama. Ulangi (sel 2 sudah mencoba sampai 6 kali). Jika tetap gagal, pakai tunnel lain, misalnya ngrok (`pyngrok`, butuh authtoken yang dirahasiakan, `host_header="localhost:11434"`).
- **URL tidak muncul padahal tidak ada error**: cek `!tail -n 30 cf.log` dan `!ps aux | grep [c]loudflared`.
- **`WARNING: Unable to detect NVIDIA/AMD GPU`** saat install: pasang `pciutils lshw` lalu install ulang (sel 1 sudah memuatnya).
- **Ollama menolak dengan 403**: periksa `--http-host-header`.
- **Fallback tidak terpakai padahal Gemini gagal**: cek `LLM_FALLBACK_ENABLED=true` dan `OLLAMA_BASE_URL` terisi di proses yang sama (`env | grep -E "OLLAMA|FALLBACK"`).

## Keterbatasan

- **Kualitas SOP rendah di Qwen 1,5B.** Untuk "Cara tutup shift gimana?" jawabannya berputar dan tidak memuat langkah, dengan lima sumber dikutip yang sebagian kurang relevan. Fallback paling layak untuk `CEK_STOK`, `OMZET_PENJUALAN`, dan `PERKIRAAN_BELANJA`, yang jawabannya bersumber dari `context`.
- **Bahasa.** Tanpa system prompt, model menjawab "Halo" dalam bahasa Mandarin. Lewat `/chat` (prompt Indonesia) belum terlihat berpindah bahasa, tetapi tetap perlu dicek.
- **Angka.** Model kecil lebih rawan mengarang angka. Satu sampel benar belum cukup; periksa angka terhadap `context` pada setiap uji.
- **Tidak ada jaminan uptime.** Sesi Colab bisa putus (idle timeout, batas durasi, T4 tidak dijamin) dan quick tunnel tanpa jaminan. Fallback bersifat *best effort*: jika Ollama tidak terjangkau, `/chat` tetap mencoba Gemini dan hanya 503 bila keduanya gagal.
- **Syarat penggunaan Colab** untuk penggunaan sebagai server lewat tunnel belum dipastikan; periksa sebelum mengandalkannya.
- **Timeout Ollama** (`_TIMEOUT_S = 90` di `app/llm/ollama.py`) perlu lebih besar dari panggilan dingin pertama yang bisa mencapai puluhan detik. Saat model hangat, Ollama menjawab dalam sekitar 0,5–1,5 detik.
