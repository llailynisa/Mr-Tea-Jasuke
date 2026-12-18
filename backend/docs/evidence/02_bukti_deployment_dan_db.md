# Deployment Railway, Database Neon & Workflow GitHub

## A. Deployment Backend (W7, T1)

| Kode | Lingkungan | Skenario | Endpoint | Hasil Aktual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **W7** | **Railway** | Health check root URL publik Railway | `GET /` (`https://mr-tea-jasuke-production.up.railway.app/`) | `200 OK`, `{"success":true,"message":"Mr Tea Jasuke API is running","version":"v1"}` *(tidak menampilkan status koneksi DB; cek `/api/v1/health` untuk status DB)* | PASS |

- **Screenshot:** `../assets/railway_root_health.png`

## B. Database Persisten — PostgreSQL (Neon Tech) & Prisma ORM (T2)

- Database yang digunakan: **PostgreSQL (Neon Tech)** dengan **Prisma ORM**.
- Menyimpan data master (`menu_items`, `ingredients`, resep), transaksi (`orders`), manajemen shift (`shifts`), rekap harian (`daily_recaps`), log pergerakan stok, serta riwayat chat (`chat_history`).
- **Screenshot:** `../assets/neon_tables.png`

## C. Workflow Git/GitHub & Kontrak API (T5)

- **Repositori:** <https://github.com/llailynisa/Mr-Tea-Jasuke>
- Pengembangan menggunakan alur *branch* dan *Pull Request* serta mengacu pada kontrak API tim.
- **Screenshot:** `../assets/github_prs.png`
```[cite: 76]

---