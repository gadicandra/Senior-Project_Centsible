# Brief Presentasi Centsible: Pembagian 2 Pembicara

Durasi target: **±12 menit** (10 menit presentasi + 2 menit cadangan / transisi), lalu tanya jawab.
Deck: Canva "Centsible — Presentasi Senior Project", 10 slide.

| Pembicara | Bagian | Slide | Durasi |
|---|---|---|---|
| **Syauqi** | Cerita produk: masalah, solusi, demo | 1, 2, 3, 8, 9 | ±6 menit |
| **Adi** | Cerita teknis: teknologi, arsitektur, diagram, penutup | 4, 5, 6, 7, 10 | ±6 menit |

Logika pembagiannya: Syauqi membawa sisi **"apa dan kenapa"** (pengguna, fitur, UI), Adi membawa sisi **"bagaimana"** (stack, server, alur data). Pergantian pembicara terjadi dua kali saja (setelah slide 3 dan setelah slide 7), jadi alurnya tidak terputus-putus.

> Kalau pembagian peran di tim berbeda (mis. Syauqi yang memegang backend), cukup tukar nama di tabel; urutan slide tetap sama.

---

## Alur dan naskah per slide

### Syauqi: Pembuka sampai Solusi (±3 menit)

**Slide 1: Sampul** · 20 dtk
> "Selamat pagi. Kami Kelompok MDG dengan Centsible, aplikasi pencatat keuangan untuk mahasiswa yang cukup diisi dengan satu kalimat."

**Slide 2: Latar Belakang Masalah** · 1 menit 15 dtk
- Buka dengan pertanyaan: *"Siapa yang pernah mencoba mencatat pengeluaran lalu berhenti setelah seminggu?"*
- Tekankan dua kartu atas: **ribet (±30 detik per jajan)** → **akhirnya ditinggalkan**. Ini akar masalahnya.
- Empat kartu lain cukup disebut cepat: slang tidak dipahami, telat sadar boros, tanpa anggaran, uang tersebar di tunai/bank/e-wallet.

**Slide 3: Solusi yang Ditawarkan** · 1 menit 15 dtk
- Baca subjudul: *"Tulis transaksi seperti chat, AI yang menyusun."*
- Jelaskan tabel per baris (masalah → solusi → hasil). Angka kunci yang harus diucapkan:
  - **±1 detik** dari kalimat ke kartu konfirmasi.
  - **Nominal 100% benar** pada 99 kalimat uji (88,9% nominal + kategori tanpa koreksi).
- Kalimat penting: *"AI tidak pernah menyimpan sendiri. Semua lewat kartu konfirmasi, pengguna yang menekan Simpan."*

**Transisi ke Adi:**
> "Supaya ini bisa cepat dan tetap aman, ada beberapa pilihan teknologi. Adi akan menjelaskan."

### Adi: Teknologi sampai DFD (±4 menit 30 dtk)

**Slide 4: Teknologi & Alasan Pemilihan** · 1 menit 15 dtk
- Jangan baca semua kartu. Pilih tiga alasan yang paling "menjual":
  1. **Next.js**: satu codebase untuk UI dan API, jadi kunci AI tidak pernah sampai ke browser.
  2. **GPT-4.1 mini + Whisper di Azure Foundry**: paham slang, cepat, murah; Whisper dipilih karena model lain menggemakan prompt saat audio tidak jelas.
  3. **Supabase + RLS**: data terkunci per pengguna di level database, bukan sekadar filter di kode.

**Slide 5: Arsitektur Sistem** · 1 menit
- Telusuri dari kiri ke kanan dengan jari/pointer: Pengguna → HTTPS → Caddy → Next.js → Azure Foundry & Supabase.
- Sebut alasan VM: *"Azure for Students membatasi Container Apps, jadi kami pakai satu VM dengan Docker Compose dan Caddy yang memasang HTTPS otomatis."*
- GitHub Actions: memicu ringkasan mingguan setiap Senin 06.00 WIB.

**Slide 6: Use Case Diagram** · 1 menit
- Aktor utama Pengguna dengan 8 use case. Tekankan relasi **«include»**: catat lewat kalimat dan suara **selalu** melewati "Konfirmasi hasil AI".
- Dua aktor sistem: Azure Foundry (membaca kalimat) dan Penjadwal (GitHub Actions).

**Slide 7: Data Flow Diagram Level 1** · 1 menit 15 dtk
- Tiga proses, ceritakan sebagai satu perjalanan:
  - **1.0 Baca**: kalimat/suara → Azure Foundry → hasil JSON → kartu konfirmasi.
  - **2.0 Simpan**: setelah tekan Simpan → D1 Transaksi & Dompet.
  - **3.0 Analisis**: baca D1 + D2 Anggaran → status anggaran & peringatan; tiap minggu menulis D3 Insight.

**Transisi ke Syauqi:**
> "Itu di balik layarnya. Sekarang kita lihat langsung di aplikasinya."

### Syauqi: Demo (±2 menit 30 dtk)

**Slide 8: Demonstrasi Penggunaan** · 15 dtk (pengantar), lalu pindah ke HP/laptop
Urutan demo live (sesuai slide):
1. Ketik **"beli bensin gocap kemarin"** → tunjuk badge *gocap = 50.000*, kategori Transport, tanggal kemarin → **Simpan**.
2. Tekan mic, ucapkan **"makan siang dua puluh lima ribu"** → kartu Rp 25.000 · Makan.
3. Buka **Anggaran**: tunjuk status Aman / Hampir habis / Melebihi, lalu **Ringkasan** minggu lalu.
4. Buka **Dompet** (Pengaturan): saldo tunai berubah sesuai transaksi barusan.

**Slide 9: DEMO (video)**: *cadangan*. Putar video `CentsibleDemo` (70 dtk) **hanya jika** demo live gagal (internet/mic bermasalah). Jika demo live lancar, lewati slide ini.

### Adi: Penutup (±30 dtk)

**Slide 10: Thank you**
> "Ringkasnya: mencatat jadi ±1 detik, nominal akurat, dan data aman per pengguna. Aplikasinya bisa dicoba di centsible-ga.japaneast.cloudapp.azure.com. Terima kasih, kami siap menerima pertanyaan."

---

## Pembagian tanya jawab

| Topik pertanyaan | Dijawab oleh |
|---|---|
| Fitur, UX, alasan desain layar, hasil uji pengguna | Syauqi |
| Akurasi AI, prompt, kenapa GPT-4.1 mini / Whisper | Adi |
| Keamanan (RLS, CSRF, kunci API), database | Adi |
| Deploy, biaya Azure, kenapa VM | Adi |
| Pengembangan ke depan, target pengguna | Syauqi (Adi menambahkan sisi teknis bila perlu) |

**Pertanyaan yang kemungkinan muncul dan jawaban singkatnya:**
- *"Kalau AI salah baca?"* → Tidak ada yang tersimpan tanpa konfirmasi; nominal dicek ulang oleh kode di server; tiap koreksi pengguna dicatat untuk mengukur akurasi.
- *"Data saya aman?"* → Row Level Security di semua tabel: database sendiri yang menolak akses ke data pengguna lain.
- *"Biaya AI?"* → Ada kuota harian per pengguna; model mini dipilih karena murah dan cukup akurat.
- *"Kalau AI mati?"* → Form manual selalu tersedia; ringkasan mingguan memakai kalimat templat.

## Checklist sebelum tampil
- [ ] Login di HP/laptop demo sudah aktif (akun Google), data contoh sudah ada (dompet, anggaran yang hampir habis).
- [ ] Izin mikrofon browser sudah diberikan; uji satu kali rekaman di ruangan.
- [ ] Video `remotion/out/centsible-demo.mp4` sudah dirender (`pnpm video:render`) dan diunggah ke slide 9.
- [ ] Gladi bersih dengan stopwatch: target selesai ≤ 12 menit.
