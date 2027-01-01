# Portal Resmi & CMS Digital — MTsN 2 Kota Tangerang

Aplikasi web resmi dan Content Management System (CMS) **MTsN 2 Kota Tangerang** berbasis React, Vite, TypeScript, Tailwind CSS v4, dan **Firebase Cloud Firestore** dengan autentikasi **Google Sign-In**.

## Fitur Utama

- **Portal Publik (Layer 1)**
  - Hero banner dinamis, profil & sambutan kepala madrasah, statistik, layanan cepat, menu navigasi dinamis, dan footer 4 kolom.
  - Informasi SPMB / PPDB dengan pengaturan **background transparan**, opasitas latar, mode penyesuaian gambar, proporsi kolom, lebar, dan batas tinggi maksimal banner.
  - Berita & artikel, pengumuman, agenda kegiatan, halaman dinamis, dokumen unduhan, galeri foto/video (lightbox & navigasi sentuh), dan formulir kontak.
  - Desain modern *glassmorphism* dan responsif untuk desktop, tablet, dan HP Android.
- **Dashboard Admin CMS (Layer 2)**
  - Autentikasi **Google Sign-In** dengan kontrol akses berbasis peran (**RBAC**: `super_admin`, `admin_website`, `editor`, `kontributor`, `kepala_madrasah`, `operator`).
  - Alur persetujuan editorial (`draft` → `review` → `approved` → `published`).
  - Media Library terintegrasi Firestore (`media://...`).
  - **Backup & Restore** selektif (ekspor/impor JSON termasuk opsi aset media, pesan kontak, dan log aktivitas; mode *Gabung & Perbarui* dan *Pulihkan Penuh*; backup pengaman satu klik; riwayat lokal).
  - Log audit aktivitas admin (*append-only*).

## Struktur Folder

```text
.
├── public/assets/aistudio/          # Aset gambar statis
├── src/
│   ├── assets/images/               # Gambar bawaan madrasah (disalin otomatis saat build)
│   ├── components/
│   │   ├── admin/                   # Modul CMS Layer 2 (Dashboard, Backup & Restore, SPMB, dll.)
│   │   ├── common/                  # Komponen bersama (SafeImage, SafeRichText, Pagination, dll.)
│   │   └── public/                  # Portal publik (PublicPortal.tsx)
│   ├── lib/                         # Layanan Firebase, CMS, media, utilitas, dan data awal
│   ├── types/                       # Definisi tipe TypeScript (cms.ts)
│   ├── App.tsx                      # Entry aplikasi & integrasi auth/CMS
│   ├── index.css                    # Styling Tailwind CSS v4 & glassmorphism
│   └── main.tsx                     # Root render React
├── firebase-applet-config.json      # Konfigurasi proyek Firebase
├── firebase-blueprint.json          # Skema entitas & path Firestore
├── firestore.rules                  # Aturan keamanan Firestore
├── index.html                       # Entry HTML & meta SEO
├── metadata.json                    # Identitas aplikasi
├── package.json                     # Dependensi & skrip build
├── tsconfig.json                    # Konfigurasi TypeScript
├── vercel.json                      # Konfigurasi rewrite SPA untuk Vercel
└── vite.config.ts                   # Konfigurasi Vite
```

## Konfigurasi Firebase

- **Project ID:** `data-flag-tbcxw`
- **Firestore Database ID:** `ai-studio-mtsn2kotatangera-04f155d7-9849-458d-9f8f-efeb8f3aa1ed`
- **Auth Provider:** Google Sign-In (`signInWithPopup`)

## Menjalankan di Lokal

```bash
npm install
npm run dev
```

Aplikasi berjalan di `http://localhost:3000`.

### Perintah Lainnya

```bash
npm run build      # Build produksi ke folder dist/
npm run lint       # Cek tipe TypeScript (tsc --noEmit)
npm run lint:rules # Validasi aturan keamanan Firestore
npm run push:auto  # Cek lint/rules/build lalu commit & push otomatis ke GitHub
```

## Auto-Push & CI GitHub

- Jalankan `npm run push:auto` (atau `npm run push:auto -- "pesan commit"`) dari komputer lokal setelah repositori Git terhubung ke `origin`. Skrip otomatis menjalankan pengecekan TypeScript, `firestore.rules`, dan build produksi, serta menolak commit jika ada file `.env` rahasia yang ikut ter-stage.
- Tambahkan `--skip-checks` jika ingin melewati pengecekan build lokal.
- Setiap *push* atau *pull request* ke branch `main` otomatis diperiksa oleh GitHub Actions (`.github/workflows/ci.yml`).

## Publikasi ke Vercel

1. Push repositori ini ke GitHub (pastikan `vercel.json` dan `firebase-applet-config.json` ikut terunggah).
2. Di [vercel.com](https://vercel.com), klik **Add New… → Project** dan pilih repositori ini.
3. Pastikan pengaturan build:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Klik **Deploy**.
5. **Wajib:** Tambahkan domain Vercel Anda (contoh: `nama-proyek.vercel.app`) ke **Firebase Console → Authentication → Settings → Authorized domains** agar login Google di CMS berfungsi.
