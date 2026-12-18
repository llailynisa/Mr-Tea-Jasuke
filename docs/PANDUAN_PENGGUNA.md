# Buku Panduan Pengguna Aplikasi Mr. Tea & Jasuke

## 1. Tentang Aplikasi

Aplikasi Mr. Tea & Jasuke adalah sistem manajemen operasional berbasis web yang dirancang khusus untuk membantu toko mencatat pesanan, memantau stok bahan baku secara otomatis, mengelola serah terima shift, serta melihat rekap harian dan perkiraan belanja dalam satu tempat.

**Tujuan Utama Aplikasi:**

- Mempercepat proses rekapitulasi operasional harian.
- Mengurangi risiko kesalahan hitung transaksi maupun sisa stok.
- Mempermudah pelacakan selisih stok saat pergantian shift.
- Mendukung keputusan pembelian bahan baku berbasis data (data-driven).

Aplikasi ini bersifat berbasis web (responsif untuk desktop maupun perangkat seluler), sehingga dapat diakses langsung melalui peramban Google Chrome di laptop maupun ponsel tanpa memerlukan instalasi aplikasi tambahan atau printer struk fisik.

---

## 2. Peran Pengguna & Hak Akses

Aplikasi menerapkan pembatasan hak akses berbasis peran (Role-Based Access Control / RBAC). Halaman apa pun di dalam aplikasi tidak dapat diakses tanpa melakukan login terlebih dahulu.

| Fitur / Modul | Karyawan | Pemilik |
| :--- | :---: | :---: |
| Membuka & Menutup Shift | ✓ Ya | ✓ Ya |
| Mencatat Pesanan (PoS) | ✓ Ya | ✓ Ya |
| Mencatat Barang Masuk | ✓ Ya | ✓ Ya |
| Melihat Stok & Riwayat Pesanan | ✓ Ya | ✓ Ya |
| Bertanya ke Asisten Toko (Chatbot) | ✓ Ya | ✓ Ya |
| Melihat Rekap Harian per Tanggal | ✗ Tidak | ✓ Ya |
| Melihat Perkiraan Belanja Besok | ✗ Tidak | ✓ Ya |
| Melihat Dasbor Analitik (Omzet, Menu Terlaris, Selisih Stok) | ✗ Tidak | ✓ Ya |
| Mengelola Data Master (Menu, Bahan Baku, Takaran) | ✗ Tidak | ✓ Ya |

---

## 3. Memulai Penggunaan

### 3.1 Cara Masuk (Login) ke Aplikasi

1. Buka peramban Google Chrome di laptop atau ponsel.
2. Kunjungi alamat resmi aplikasi web Mr. Tea & Jasuke.
3. Masukkan **Nama Pengguna** (Username) dan **Kata Sandi** (Password) sesuai akun yang telah diberikan (tersedia akun demo untuk peran Karyawan maupun Pemilik).
4. Klik tombol **Masuk**. Tampilan menu navigasi akan menyesuaikan peran akun Anda secara otomatis.

### 3.2 Penanganan Pesan "Server Sedang Dinyalakan" (Cold Start)

Karena layanan server menggunakan infrastruktur cloud yang otomatis masuk ke mode tidur setelah tidak aktif selama beberapa waktu, pesan "Server sedang dinyalakan" dapat muncul saat pertama kali diakses.

**Tindakan:** Tunggu sekitar 1 menit hingga server aktif kembali, lalu muat ulang (refresh) halaman peramban bila diperlukan.

### 3.3 Mengenal Indikator Status & Notifikasi

Selama menggunakan aplikasi, perhatikan indikator visual berikut:

- **Notifikasi Status Transaksi:** Aplikasi menampilkan pesan status Berhasil (hijau), Gagal (merah), atau Sedang Diproses saat menyimpan data.
- **Label "Simulasi":** Menandakan data tersebut merupakan data buatan tim untuk keperluan demonstrasi/pengujian, bukan transaksi riil toko.
- **Label "Asumsi":** Pada daftar menu, label ini menandakan takaran resep belum dikonfirmasi secara resmi oleh Pemilik dan masih menggunakan perkiraan awal tim.

---

## 4. Alur Kerja Operasional Harian

Operasional toko dibagi ke dalam tiga (3) shift per hari. Berikut urutan standar penggunaan aplikasi dari awal hingga akhir hari:

1. **Login:** Masuk menggunakan akun masing-masing.
2. **Buka Shift:** Cocokkan stok awal di layar dengan kondisi fisik di rak, lalu buka shift.
3. **Catat Pesanan (PoS):** Input setiap transaksi penjualan (Toko maupun Shopee Food) sepanjang shift berjalan.
4. **Catat Barang Masuk:** Input setiap ada pembelian atau penambahan bahan baku baru.
5. **Tutup Shift & Audit Stok:** Hitung stok fisik di akhir shift, input ke sistem untuk melihat selisih, beri catatan bila perlu, lalu tutup shift.
6. **Tinjauan Pemilik:** Setelah shift ketiga (malam) ditutup, sistem otomatis menyusun Rekap Harian dan Perkiraan Belanja untuk keesokan harinya agar dapat ditinjau oleh Pemilik.

---

## 5. Panduan Operasional Karyawan & Pemilik

### 5.1 Membuka Shift

1. Buka menu **Shift** pada navigasi.
2. Pilih sesi shift yang akan dijalankan (sistem dapat mengusulkan urutan shift berikutnya secara otomatis).
3. Cocokkan jumlah stok awal bahan baku yang tampil di layar dengan stok fisik yang tersedia di rak/penyimpanan.
4. Centang kotak konfirmasi kesesuaian stok, lalu klik **Buka Shift**.

**Catatan Penting:**

- Stok awal diambil otomatis dari hasil penutupan shift sebelumnya (atau dari Data Master bahan jika belum ada riwayat penutupan shift).
- Shift akan terus berstatus aktif sampai ditutup secara resmi melalui aplikasi. Keluar (logout) atau menutup tab Chrome tidak otomatis menutup shift.

### 5.2 Mencatat Pesanan (Point of Sale / PoS)

1. Buka halaman **PoS**.
2. Pilih kanal penjualan: **Toko** atau **Shopee Food**. Daftar harga akan menyesuaikan kanal yang dipilih secara otomatis (pesanan Shopee Food tetap diinput manual oleh karyawan).
3. Ketuk kartu menu untuk menambahkan 1 porsi ke dalam nota pesanan.
4. Atur jumlah porsi menggunakan tombol tambah/kurang atau kolom angka bila diperlukan.
5. Periksa kembali daftar pesanan dan total tagihan pada nota, lalu klik **Simpan Pesanan**.

**Aturan & Perilaku Sistem:**

- Total harga dihitung secara otomatis oleh sistem.
- Input jumlah kosong, bernilai 0, atau negatif akan ditolak dan sistem menampilkan pesan perbaikan.
- Stok bahan baku terpotong secara otomatis sesuai resep/takaran menu saat pesanan tersimpan.
- Menu yang tampil redup dengan keterangan **"Bahan kurang"** tidak dapat dipilih karena stok salah satu bahan bakunya tidak mencukupi.

**Prosedur Kesalahan Input:** Jika terjadi kesalahan pencatatan pesanan, ikuti prosedur koreksi yang berlaku di toko dan catat kejadian tersebut pada catatan shift untuk ditinjau Pemilik. Dilarang mengubah catatan transaksi di luar kewenangan akun.

### 5.3 Mencatat Barang Masuk

1. Buka halaman **Stok**, lalu pilih tombol **Catat Barang Masuk**.
2. Pilih nama bahan baku dan masukkan jumlah pembelian yang masuk.
3. Klik tambah baris apabila ingin mencatat beberapa bahan sekaligus dalam satu waktu.
4. Isi kolom catatan (misalnya nama pemasok atau keterangan tambahan) bila diperlukan.
5. Klik **Simpan Barang Masuk**.

**Catatan:** Stok akan langsung bertambah setelah data tersimpan. Input jumlah kosong atau negatif akan ditolak sistem.

### 5.4 Memantau Stok Bahan Baku

Buka halaman **Stok** untuk memantau sisa ketersediaan bahan baku secara real-time.

- **Status Stok Minimum:** Sistem membandingkan sisa stok dengan batas minimum pada Data Master. Bahan yang menyentuh batas minimum akan diberi penanda **"Hampir habis"**.
- **Riwayat Pergerakan Stok:** Menampilkan log terperinci mulai dari penambahan barang masuk, pengurangan otomatis dari pesanan, hingga penyesuaian saat tutup shift.
- **Indikator Risiko Habis:** Jika fitur indikator risiko habis (Aman, Waspada, Kritis) aktif, status tersebut merupakan hasil prediksi pola pemakaian, bukan angka stok fisik aktual.

### 5.5 Menutup Shift & Audit Selisih Stok

1. Pastikan seluruh transaksi penjualan selama shift telah diinput ke PoS.
2. Buka halaman **Shift**, lalu pilih **Tutup Shift**.
3. Periksa ringkasan jumlah pesanan, total omzet, dan barang masuk selama shift berlangsung.
4. Hitung jumlah fisik setiap bahan baku di toko, lalu masukkan angkanya ke kolom stok fisik.
5. Tinjau kolom **Selisih Stok** yang dihitung otomatis. Wajib tambahkan catatan penjelasan untuk bahan yang selisihnya melewati batas toleransi (misalnya tumpah, rusak, atau lupa tercatat).
6. Isi catatan umum shift bila diperlukan.
7. Klik **Tutup Shift** dan lakukan konfirmasi akhir.

**Rumus Perhitungan Selisih:**
```
Selisih = Stok Fisik - Stok Tercatat
```

- Hasil negatif (-) menandakan stok fisik di rak lebih sedikit dibandingkan catatan sistem (kekurangan stok).
- Hasil positif (+) menandakan stok fisik lebih banyak dibandingkan catatan sistem.

**Catatan Penting:** Hanya angka stok fisik yang dikirim ke server. Catatan selisih dan catatan shift hanya tersimpan lokal di peramban Anda untuk sesi ini dan tidak dikirim ke server.

Setelah shift ditutup, rekap shift tersimpan permanen dan angka stok fisik menjadi acuan stok awal bagi shift berikutnya.

---

## 6. Panduan Fitur Khusus Pemilik

### 6.1 Rekap Harian

Buka menu **Rekap Harian**, lalu pilih tanggal tertentu untuk melihat laporan lengkap aktivitas penjualan, total omzet, dan rincian setiap sesi shift pada tanggal tersebut.

### 6.2 Perkiraan Belanja (Prediksi Kebutuhan Bahan)

Halaman **Perkiraan Belanja** menampilkan estimasi kebutuhan bahan baku untuk keesokan harinya berdasarkan pola riwayat penjualan yang dihitung oleh model Machine Learning. Halaman ini juga menampilkan metrik evaluasi akurasi model (MAE dan RMSE).

- Gunakan angka perkiraan sebagai referensi keputusan belanja dan selalu cocokkan dengan stok fisik sebelum membeli.
- Jika layanan AI/prediksi sedang tidak tersedia, sistem akan menampilkan pesan pemberitahuan ramah, sementara fitur utama (PoS dan Stok) tetap berjalan normal.

### 6.3 Dasbor Analitik Interaktif

Dasbor menyajikan visualisasi omzet, peringkat menu terlaris, dan tren selisih stok. Gunakan filter **Tanggal** dan **Shift** untuk mempersempit analisis. Angka pada dasbor terhubung langsung dengan data Rekap Harian sehingga nilainya konsisten.

### 6.4 Pengelolaan Data Master (Menu, Bahan Baku, & Takaran)

Pemilik memiliki kendali penuh untuk menambah, mengubah, atau memperbarui:

- Daftar menu beserta harga jual per kanal (Toko dan Shopee Food).
- Daftar bahan baku, satuan ukur, dan batas stok minimum.
- Takaran resep per menu (komposisi bahan yang terpotong otomatis setiap kali 1 porsi menu terjual). Pastikan angka takaran selalu akurat agar pemotongan stok berjalan presisi.

---

## 7. Asisten Toko (Chatbot Operasional)

Asisten Toko adalah asisten virtual berbasis AI yang mampu menjawab pertanyaan operasional dalam Bahasa Indonesia—mulai dari pengecekan sisa stok, ringkasan omzet, hingga panduan SOP pembuatan minuman—lengkap dengan sitasi sumber dokumennya.

**Cara Menggunakan:**

1. Klik tombol **Asisten** di sudut kanan bawah layar (tombol melayang dengan ikon chatbot).
2. Ketik pertanyaan Anda pada kolom pesan, lalu tekan **Kirim**.
3. Baca jawaban beserta referensi sumber yang ditampilkan di bawah balasan.

**Contoh Pertanyaan:**

- "Berapa takaran gula untuk membuat lemon tea?"
- "Bagaimana langkah-langkah menyeduh teh oplosan?"
- "Berapa sisa stok gula karamel saat ini?"

**Batasan Sistem (Guardrails):**

- Pertanyaan kosong tidak akan diproses.
- Pertanyaan di luar konteks operasional toko Mr. Tea & Jasuke akan ditolak secara sopan.
- Apabila layanan chatbot mengalami gangguan teknis, seluruh fitur operasional lain tetap dapat digunakan tanpa kendala.

---

## 8. Standar Operasional Prosedur (SOP) Pembuatan Produk

### 8.1 SOP Penyeduhan Teh Oplosan

1. Siapkan takaran teh oplosan ke dalam saringan kain khusus.
2. Rebus 6 liter air bersih hingga mendidih bergelombang, lalu matikan kompor.
3. Tunggu beberapa saat hingga permukaan air tenang, masukkan saringan teh, dan tutup rapat dandang.
4. Diamkan proses ekstraksi selama tepat 14 menit, kemudian saring air teh ke dalam termos penyimpanan yang sudah disiapkan.
5. Cuci dan bersihkan seluruh peralatan setelah digunakan.

### 8.2 SOP Pembuatan Gula Karamel

**Takaran Standar:** 1 kg gula pasir, 500 ml air bersih, dan sedikit garam.

1. Rebus 500 ml air hingga mendidih.
2. Masukkan 1 kg gula pasir secara bertahap sambil terus diaduk hingga larut sempurna dan berubah warna menjadi karamel.
3. Tambahkan sedikit garam untuk menyeimbangkan rasa, matikan kompor, lalu saring cairan gula ke wadah penyimpanan.
4. Cuci bersih peralatan segera setelah selesai.

### 8.3 Tabel Takaran Standar Minuman

| Nama Menu Minuman | Takaran & Cara Penyajian Standar |
| :--- | :--- |
| **Tea** | Gula sedang: 40–45 ml gula + 205–210 ml air teh |
| **Jeruk** | 50 ml gula + 200 ml air matang, lalu tambahkan perasan jeruk segar |
| **Milk Tea** | 50 ml gula + 200 ml air teh, lalu tambahkan susu sesuai takaran |
| **Tea Rasa / Nutrisari** | 30 ml gula + 220 ml air teh, lalu tambahkan bubuk perisa |
| **Tea Kampul** | 50 ml gula + 200 ml air teh, lalu tambahkan 3 potong kecil jeruk nipis |
| **Lemon Tea** | 50 ml gula + 200 ml air teh, lalu tambahkan perasan jeruk nipis |
| **Soda Gembira** | 30 ml sirup, 1 sachet susu kental manis, es batu, lalu tuang Fanta putih paling akhir |

**Catatan Penyajian Soda Gembira:** Tuangkan seluruh bahan sesuai urutan di atas dan jangan diaduk agar gradasi lapisan minuman tetap terjaga saat disajikan.

---

## 9. Tanya Jawab & Pemecahan Masalah (FAQ & Troubleshooting)

**Q: Apakah keluar (logout) dari aplikasi otomatis menutup shift?**  
A: Tidak. Sesi shift tetap berjalan di sistem sampai Anda menutupnya secara eksplisit melalui halaman Shift → Tutup Shift.

**Q: Mengapa tombol menu tertentu tidak bisa diklik pada halaman PoS?**  
A: Periksa label keterangan pada kartu menu. Jika tertulis "Bahan kurang", artinya stok salah satu bahan baku tidak mencukupi. Segera lakukan pengisian ulang dan catat melalui fitur Catat Barang Masuk.

**Q: Pesanan gagal disimpan saat menekan tombol Simpan Pesanan, apa yang harus dilakukan?**  
A: Periksa kestabilan koneksi internet Anda, pastikan jumlah pesanan terisi angka valid (tidak kosong, 0, atau negatif), lalu ulangi penyimpanan. Jika masih gagal, catat transaksi secara manual sementara dan laporkan ke Pemilik.

**Q: Jumlah stok fisik berbeda dengan stok tercatat di aplikasi, apakah sistem error?**  
A: Tidak selalu. Selisih stok memang dirancang untuk dideteksi saat tutup shift. Tuliskan penyebab selisih pada kolom catatan (misalnya bahan tumpah, takaran berlebih, atau lupa diinput) agar Pemilik dapat menelusurinya.

**Q: Mengapa menu Rekap Harian, Dasbor, atau Data Master tidak muncul di akun saya?**  
A: Fitur-fitur tersebut memiliki hak akses terbatas dan hanya muncul apabila Anda masuk menggunakan akun dengan peran Pemilik.

**Q: Aplikasi menampilkan pesan "Server sedang dinyalakan" cukup lama.**  
A: Server sedang melakukan cold start setelah tidak digunakan. Tunggu sekitar 1 menit, lalu muat ulang (refresh) halaman Chrome Anda.

**Q: Tampilan antarmuka di ponsel terlihat terpotong atau tidak pas.**  
A: Pastikan Anda menggunakan peramban Google Chrome versi terbaru. Jika kendala berlanjut, laporkan ke tim pengembang dengan menyertakan tipe ponsel yang digunakan.

---

## 10. Bantuan, Umpan Balik, & Kontak Tim Pengembang

Apabila mengalami kendala teknis atau memiliki saran pengembangan aplikasi, silakan hubungi Tim Pengembang A26-CS164 atau isi formulir kuesioner umpan balik yang dibagikan pada sesi demo aplikasi.

Untuk kebutuhan dokumentasi teknis lanjutan, pengguna juga dapat merujuk pada dokumentasi repositori proyek (README Web/API, README Data, dan README AI).

---

## 11. Riwayat Pembaruan Dokumen

| Tanggal | Versi & Perubahan | Penyusun |
| :--- | :--- | :--- |
| 2026-12-16 | Versi 1.0: Penyusunan buku panduan pengguna lengkap (alur operasional, fitur pemilik, asisten toko, SOP minuman, dan pemecahan masalah). Koreksi: Asisten Toko adalah popup melayang, bukan halaman terpisah. Tambahan: Catatan selisih dan catatan shift bersifat lokal. | Tim A26-CS164 Asah 2026 |
