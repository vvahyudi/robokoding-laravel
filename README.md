# RoboKoding (Laravel + Inertia React)

Transformasi penuh aplikasi web EdTech **RoboKoding** (*Petualangan Robot Belajar Koding SD Kelas 1–6 — Kurikulum Merdeka Fase A–C*) ke **Laravel 13 + PHP 8.4 + Inertia.js (React 19 + TypeScript + Tailwind CSS v4)** dengan tampilan, tema, dan fitur 100% identik dengan versi sumbernya.

## Fitur Utama

- **Pembelajaran 3 Fase SD (7 Modul & 30 Level):** Fase A (Kelas 1–2, panah langsung + urutan angka/abjad), Fase B (Kelas 3–4, perulangan `Ulangi Nx` & detektif bug), dan Fase C (Kelas 5–6, logika `Jika–Maka`, loop pintar, & efisiensi `parSteps`).
- **Studio Kurikulum 5 Pilar (`/kurikulum`):** Manajemen Modul Ajar Utuh (Tujuan/CP/TP, Materi, Metode & Skenario JP, Media, Evaluasi & Rubrik KKTP), *Constructive Alignment Analyzer*, *State-Space BFS Solvability Validator* di server & editor, AI Co-Author 5 Pilar, AI Level Generator, serta ekspor PDF Kop Surat Sekolah.
- **Ruang Murid & Evaluasi (`/murid`) + Stasiun Ujian 1-on-1 (`/ujian`):** Agregasi progres SQL Pushdown (`GROUP BY`), timer 2 menit dengan rubrik progres parsial & *offline recovery*, serta cetak daftar nilai PDF.
- **Model SaaS Hybrid B2C + B2B Multi-Tenant (`/akun`, `/berlangganan`, `/admin`):** Zero-Friction Freemium, akun Orang Tua (Kode Keluarga) & Guru/Sekolah (Kode Kelas + PIN Gabung), pembayaran QRIS Statis kode unik 3 digit dengan verifikasi atomik 1-klik, serta webhook adapter `POST /api/webhooks/payment` (Midtrans/Duitku/Mayar).
- **Gemini AI & Suara Natural HD:** Gemini Native TTS (`gemini-3.8-flash-lite-tts` dengan fallback Web Speech API `id-ID`), *Bibo AI Coach*, *Tanya Bibo AI*, dan generator soal/kurikulum.
- **3 Tema `tweakcn` (`oklch`) Anti-FOUC:** *Ocean Breeze*, *Kodama Grove*, dan *Cosmic Night* (dark mode) dengan frame putih permanen untuk QRIS.

## Kebutuhan Tools

- **PHP 8.4+** dengan ekstensi `pdo_pgsql`, `pdo_sqlite`, `openssl`, `mbstring`, `curl`, `intl`, `gd`, `zip`, `bcmath`, `sodium`, `fileinfo`
- **Composer 2.x**
- **Node.js 20+** & **Bun** (atau npm)
- **PostgreSQL (Neon)** atau SQLite

## Menjalankan Secara Lokal

1. Pastikan `.env` sudah terisi (`DB_CONNECTION=pgsql`, `DB_URL` / `DATABASE_URL`, `TEACHER_PASSCODE`, `SESSION_SECRET`, `GEMINI_API_KEY`).
2. Build aset frontend (atau jalankan Vite dev server):
   ```bash
   bun run build
   ```
3. Jalankan server Laravel:
   ```bash
   php artisan serve --port=8000
   ```
   Untuk pengembangan live HMR (Laravel + Vite bersamaan):
   ```bash
   composer run dev
   ```
4. Buka di browser: `http://127.0.0.1:8000`

## Migrasi & Seeding Aman

- Migrasi `database/migrations/2026_12_23_000001_create_robokoding_schema.php` bersifat **non-destruktif** (`Schema::hasTable` guard) sehingga aman dijalankan pada database kosong maupun database Neon existing.
- Untuk mengisi data awal pada database baru:
  ```bash
  php artisan migrate
  php artisan db:seed
  ```

## Pengujian Otomatis

Test suite PHPUnit berjalan pada SQLite `:memory:` (`phpunit.xml`) sehingga tidak menyentuh data produksi Neon:

```bash
php artisan test
bun run typecheck
bun run build
```
