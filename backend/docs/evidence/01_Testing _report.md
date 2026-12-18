# Laporan Pengujian Backend — Mr. Tea & Jasuke (A26-CS164)

- **URL Production (Railway):** `https://mr-tea-jasuke-production.up.railway.app`
- **URL Lokal:** `http://localhost:3000/api/v1`
- **Repositori GitHub:** <https://github.com/llailynisa/Mr-Tea-Jasuke>
- **Database:** PostgreSQL (Neon Tech) + Prisma ORM

## Ringkasan Bukti Pengujian

| Kategori | Cakupan | Status | File Detail / Bukti |
| :--- | :--- | :--- | :--- |
| **Skenario Utama (Postman)** | U-01 s.d. U-50 (POS, Stok, Shift 1–3, RBAC, Proxy AI) | PASS | `evidence/01_uji_postman_skenario_utama.md` + Koleksi Postman JSON |
| **Resilience & Edge Case** | Stok kurang (`409`), Low stock, AI mati (`503`), Fallback Forecast, Persistensi Chat | PASS *(catatan: `modelVersion: null`)* | `evidence/02_uji_resilience_dan_edge_case.md` |
| **Deployment & Infrastruktur** | Railway (W7), Neon PostgreSQL (T2), GitHub PR (T5) | PASS | `evidence/03_bukti_deployment_dan_db.md` + Screenshot di `assets/` |
| **Automated Test & Server Lokal** | `npm run dev` & `npm test` (Jest: 5 suites, 26 tests) | PASS | `evidence/04_log_automated_test.md` + `assets/jest_npm_test.png` |
```[cite: 76]

Kalau kamu mau, aku bisa langsung buatkan teks siap *copy-paste* untuk **masing-masing file** (`01_uji_postman_skenario_utama.md`, `02_uji_resilience_dan_edge_case.md`, dst.) supaya kamu tinggal buat file-nya di repo. Mau mulai dari file yang mana dulu?