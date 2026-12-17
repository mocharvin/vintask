# Development Roadmap — VinTask

Roadmap berikut disusun secara bertahap dan praktis untuk tim beranggotakan dua mahasiswa Informatika.

## Phase 1 — Foundation & Frontend Refactoring (`v0.2.0`) — *Current*
- Standardisasi repositori (`README.md`, `AGENTS.md`, `CHANGELOG.md`, `.gitignore`, `docs/`).
- Pemecahan prototipe monolithic `tugasKuliah.html` menjadi modul ES Modules di `client/`.
- Penghapusan inline event handler dan penerapan event delegation.
- Perbaikan bug kritis frontend (XSS pada toast, kalkulasi deadline timezone-safe, recovery `localStorage`, reset state saat logout, konfirmasi hapus, counter dinamis, dan ownership check sementara).

## Phase 2 — Backend & Database Architecture (Next)
- Penentuan stack backend dan database yang disepakati bersama oleh tim (belum ditetapkan pada Phase 1).
- Perancangan skema database relasional (`users`, `courses`, `tasks`) dan kontrak REST API (`docs/API_CONTRACT.md`).
- Implementasi REST API untuk autentikasi dan CRUD tugas.

## Phase 3 — Production-Grade Authentication & Authorization
- Hashing password di sisi server (mis. `bcrypt` / `argon2`) dan penghapusan total password plaintext serta akun default hardcoded.
- Implementasi autentikasi berbasis token/sesi aman (mis. `HttpOnly` cookie).
- Enforcement otorisasi berbasis kepemilikan dan role sepenuhnya di sisi server.

## Phase 4 — Frontend-Backend Integration
- Mengganti implementasi `authService.js` dan `taskService.js` dari `localStorage` ke `fetch()` API tanpa mengubah layer UI.
- Menambahkan loading state dan penanganan error jaringan.

## Phase 5 — Automated Testing & Deployment
- Pengujian integrasi API dan regression test frontend.
- Persiapan build produksi (termasuk pinning aset/CDN) serta deployment frontend, backend, dan database.
