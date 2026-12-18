# Bukti 02 — Uji Resilience, Edge Case & Integrasi AI

Pengujian kasus batas (*edge case*) dan ketahanan sistem (*resilience*) pada backend **Mr. Tea & Jasuke**.

## A. Tabel Hasil Uji Edge Case & Resilience

| Kode | Lingkungan | Skenario / Fitur Pengujian | Endpoint / Aksi | Hasil Aktual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **W3** | Lokal | Validasi ketersediaan stok: order ditolak sebelum stok dipotong (`menuItemId: 1`, `quantity: 99999`) | `POST /orders` | `409 CONFLICT`, ditolak karena stok Daun Teh (butuh `499995 g`, tersedia `2000 g`), Gula Pasir (butuh `2499975 g`, tersedia `5000 g`), dan Cup M (butuh `99999 pcs`, tersedia `200 pcs`) tidak mencukupi. *Catatan: membuktikan penolakan sebelum pemotongan stok, bukan pengujian rollback parsial multi-item.* | PASS |
| **W3** | Lokal | Daftar stok menipis berisi bahan di bawah minimum | `GET /api/v1/stock/low` | `200 OK`, `BHN-01` Daun Teh: `currentStock: 2000`, `minStock: 2500`, `criticalStock: 150`, `status: "WASPADA"`. *Catatan: `minStock` BHN-01 diubah sementara dari `300` (data master awal) menjadi `2500` khusus untuk memicu respons stok menipis, lalu dikembalikan ke nilai semula.* | PASS |
| **W13, T3, T4** | Lokal | AI Service mati / tidak terjangkau saat memanggil forecast | `POST /api/v1/forecast` | **`503 Service Unavailable`**, `code: "AI_UNAVAILABLE"`, pesan ramah layanan AI tidak tersedia; Express tetap berjalan normal. *(Pengujian `POST /chat` dan `GET /stock/risk` saat AI mati belum dicatat terpisah.)* | PASS |
| **T4** | Lokal | Order tetap berhasil saat AI Service mati | `POST /api/v1/orders` | `201 Created`, Teh Ori (A) qty `2`, `totalAmount: 6000`; `BHN-01` tetap terdeteksi pada `lowStock` (`currentStock: 1990`). Fitur PoS tidak bergantung pada AI Service. | PASS |
| **W13, T3** | Lokal (AI Service langsung) | Forecast fallback saat total riwayat kosong (`< 14` hari) | `POST http://127.0.0.1:8000/forecast` | `200 OK`, `targetDate: "2026-12-19"`, `warnings: ["Riwayat harian tidak tersedia; fitur lag memakai data latih."]`; `BHN-01` diprediksi `predictedQty: 530.0`, `recommendedRestock: 730.0` (dihitung dari payload uji `currentStock: 100.0`, `minStock: 300.0` dengan rumus $\max(0, 530 + 300 - 100)$). *Catatan: kasus satu bahan masuk `skipped` (`INSUFFICIENT_HISTORY`) dirujuk ke pengujian AI Service (U-39), belum diuji melalui Express.* | PASS |
| **T2** | Lokal | Riwayat chat bertahan setelah backend restart | `POST /api/v1/chat`, lalu `GET /api/v1/chat/history?sessionId=...` setelah restart | Pesan `hai` tetap ditemukan setelah server di-restart (`sessionId: "uji-persistensi-20261218"`, `id: 5`, `success: true`, `latencyMs: 32`). *Catatan: `latencyMs: 32` berasal dari respons sapaan tanpa pemanggilan penuh LLM; gunakan **U-22** (`3020 ms`) sebagai referensi latensi Gemini.* | PASS |
| **T2** | Lokal | Field `modelVersion` pada riwayat chat | `GET /api/v1/chat/history?sessionId=...` | `modelVersion: null`; field belum terisi pada riwayat chat (dicatat sebagai keterbatasan yang diketahui). | BELUM TERISI |

## B. Katalog Kode Error Integrasi AI

| Kode Error | HTTP Status | Asal Error | Arti & Perilaku |
| :--- | :--- | :--- | :--- |
| **`AI_UNAVAILABLE`** | `503` | Express Backend | Layanan AI (FastAPI) mati, timeout, atau tidak dapat dijangkau oleh Express. |
| **`MODEL_UNAVAILABLE`** | `503` | AI Service (FastAPI) | Server FastAPI hidup, tetapi panggilan ke Gemini API gagal atau artefak model tidak dapat dimuat (dirujuk pada dokumentasi AI Service). |


---