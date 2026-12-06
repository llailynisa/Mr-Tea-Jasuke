# Ollama di Colab T4 + Cloudflare quick tunnel (T14)

Catatan setup untuk sesi demo. **Belum diuji di Colab**; sesuaikan bila ada langkah yang berbeda. Tunnel adalah bagian Alfian; dokumen ini hanya menjelaskan apa yang `/chat` butuhkan.

Yang dibutuhkan `/chat`: sebuah URL HTTPS yang meneruskan ke Ollama (`:11434`), diisi di `OLLAMA_BASE_URL`, plus `LLM_FALLBACK_ENABLED=true`.

## Sel Colab (Runtime → GPU T4)

```python
# 1. Install Ollama
!apt-get install -y zstd > /dev/null
!curl -fsSL https://ollama.com/install.sh | sh

# 2. Jalankan server di background, lalu tarik model
import subprocess, time
subprocess.Popen(["ollama", "serve"])
time.sleep(5)
!ollama pull qwen2.5:1.5b

# 3. Install cloudflared dan buka quick tunnel (tanpa akun)
!wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O cloudflared
!chmod +x cloudflared
tunnel = subprocess.Popen(
    ["./cloudflared", "tunnel", "--url", "http://localhost:11434", "--http-host-header", "localhost:11434"],
    stderr=subprocess.PIPE, text=True,
)
import re
for line in tunnel.stderr:
    m = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", line)
    if m:
        print("OLLAMA_BASE_URL =", m.group(0))
        break
```

`--http-host-header localhost:11434` dipakai karena Ollama bisa menolak request dengan header `Host` asing.

## Cek cepat dari laptop

```bash
curl -s "$OLLAMA_BASE_URL/api/chat" -d '{"model":"qwen2.5:1.5b","stream":false,"messages":[{"role":"user","content":"Halo"}]}'
```

## Hal yang perlu diingat

- URL quick tunnel **acak dan berubah tiap tunnel dibuat ulang**. Buat sekali sebelum demo, lalu perbarui `OLLAMA_BASE_URL` di Render (service ter-restart). Jangan restart tunnel di tengah sesi.
- Sesi Colab bisa putus (idle timeout, batas durasi, T4 tidak dijamin). Fallback bersifat *best effort*; jika Ollama tidak terjangkau, `/chat` tetap mencoba Gemini dan hanya 503 bila keduanya gagal.
- Periksa syarat penggunaan Colab untuk penggunaan sebagai server lewat tunnel sebelum mengandalkannya.
- Ukur latensi sebenarnya (T4 vs CPU) dan sesuaikan `_TIMEOUT_S` di `app/llm/ollama.py` bila perlu.
