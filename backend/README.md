# Mr. Tea & Jasuke API

## Setup lokal

1. Gunakan Node.js 20+ dan PostgreSQL.
2. Salin `.env.example` menjadi `.env`, lalu atur URL database dan `JWT_SECRET`.
3. Jalankan `npm ci`, `npx prisma migrate deploy`, `npx prisma db seed`, lalu `npm run dev`.
4. API berjalan di `http://localhost:3000/api/v1`.

Seed membuat akun demo `owner/owner123` dan `karyawan/karyawan123`. Akun itu hanya untuk development; seed ditolak ketika `NODE_ENV=production`. Buat akun production dengan kredensial unik dan ganti `JWT_SECRET`.

## Membuat akun production

1. Di Railway, buka Service backend → Variables, lalu tambahkan:
   - `ALLOW_PRODUCTION_USER_BOOTSTRAP=1`
   - `BOOTSTRAP_USER_NAME=Nama Pemilik`
   - `BOOTSTRAP_USER_USERNAME=namaowner`
   - `BOOTSTRAP_USER_PASSWORD=PasswordUnikMinimal12`
   - `BOOTSTRAP_USER_ROLE=OWNER`
2. Redeploy Service backend agar aplikasi menjalankan bootstrap saat startup.
3. Periksa log deployment: pastikan muncul `[BOOTSTRAP] Akun berhasil dibuat/diperbarui`.
4. Hapus kelima variabel bootstrap dari Railway agar password tidak tersimpan sebagai environment variable.
5. Redeploy sekali lagi, lalu login di frontend dengan username dan password production tersebut.

Untuk membuat dua akun, redeploy satu kali untuk akun OWNER, ubah variabel menjadi data EMPLOYEE lalu redeploy lagi.
Jangan commit password ke Git.

## Test

Test integrasi mengubah data shift dan stok. Jalankan hanya dengan `DATABASE_URL` yang menunjuk database khusus test bernama `*_test`, setelah menjalankan migrasi dan seed di database tersebut. Test menolak database yang tidak berakhiran `_test`.

```powershell
$env:DATABASE_URL='postgresql://postgres:postgres@localhost:5432/mr_tea_jasuke_test?schema=public'
npx prisma migrate deploy
npx prisma db seed
npm test
```

## Konfigurasi AI

Atur `AI_SERVICE_URL` dan, bila diperlukan, `AI_SERVICE_TOKEN` untuk mengaktifkan proxy chat dan forecast. Endpoint AI dibatasi 10 permintaan per menit per alamat IP.
