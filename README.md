# VinTask

VinTask adalah aplikasi web manajemen tugas kuliah untuk membantu mahasiswa melacak tenggat waktu (deadline), mengelompokkan tugas berdasarkan mata kuliah, dan memantau progres pengerjaan.

> **Status saat ini (`v0.5.0`):** Full-Stack VinTask — Modular Vanilla Frontend (`client/`) dilayani same-origin oleh Express (`server/`) dengan autentikasi Argon2id, sesi `HttpOnly` cookie di PostgreSQL, proteksi CSRF, dan REST API CRUD tugas.

## Fitur Utama

- Autentikasi prototipe (Login, Register, Logout, dan Session Restoration) berbasis `localStorage`.
- Tampilan berbasis role: `admin` melihat semua tugas, `user` (Mahasiswa) hanya melihat dan mengelola tugas miliknya sendiri.
- Dashboard statistik ringkasan (Total, Belum Dikerjakan, Sedang Dikerjakan, Selesai).
- Filter 9 mata kuliah preset dengan badge jumlah tugas dinamis.
- Pencarian real-time (judul & deskripsi) yang dapat dikombinasikan dengan filter mata kuliah dan status.
- CRUD tugas melalui modal form, quick status toggle, dan konfirmasi sebelum penghapusan.
- Indikator deadline akurat sesuai kalender lokal (`Terlewat`, `Hari ini!`, `X hari lagi`, `Selesai`).
- Pemulihan data `localStorage` rusak secara non-destruktif (`*_corrupted_backup`).

## Cara Menjalankan Aplikasi Secara Lokal

Karena VinTask menggunakan native JavaScript ES Modules (`<script type="module">`), aplikasi **harus dijalankan melalui local HTTP server** (bukan membuka file HTML langsung lewat `file://`).

### Opsi 1 — Python (direkomendasikan, tanpa instalasi tambahan)
```bash
python -m http.server 8000 --directory client
```
Buka browser ke: `http://localhost:8000`

### Opsi 2 — Node.js (`npx serve`)
```bash
npx serve client -l 8000
```
Buka browser ke: `http://localhost:8000`

### Akun Prototipe Default
- **Username:** `Admin`
- **Password:** `123`
- **Role:** `admin`

> **Peringatan Keamanan:** Autentikasi dan otorisasi saat ini berjalan sepenuhnya di sisi client (`localStorage`) dan **bukan keamanan tingkat produksi**. Jangan gunakan password asli atau data sensitif pada tahap prototipe ini.

## Struktur Direktori

```text
vintask/
├── .gitignore
├── AGENTS.md
├── CHANGELOG.md
├── README.md
├── client/
│   ├── index.html
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── main.js
│       ├── config/courses.js
│       ├── state/store.js
│       ├── services/
│       │   ├── storage.js
│       │   ├── authService.js
│       │   └── taskService.js
│       ├── ui/
│       │   ├── authView.js
│       │   ├── dashboardView.js
│       │   ├── modalView.js
│       │   └── toast.js
│       └── utils/
│           ├── date.js
│           └── sanitize.js
└── docs/
    ├── ARCHITECTURE.md
    ├── CONTRIBUTING.md
    ├── PROJECT_OVERVIEW.md
    ├── ROADMAP.md
    └── TESTING.md
```

## Backend Commands (Phase 2 Foundation)

```bash
npm install --prefix server
npm run migrate --prefix server
npm run seed --prefix server
npm run start --prefix server
npm test --prefix server
```

## Dokumentasi Terkait

- [Project Overview](docs/PROJECT_OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Setup & ERD](docs/DATABASE.md)
- [API Contract](docs/API_CONTRACT.md)
- [Roadmap](docs/ROADMAP.md)
- [Contributing & Git Workflow](docs/CONTRIBUTING.md)
- [Testing Guide](docs/TESTING.md)
- [AI Agent Guidelines](AGENTS.md)
