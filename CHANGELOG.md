# Changelog

Seluruh perubahan penting pada proyek **VinTask** didokumentasikan pada file ini.

## [0.5.0] - 2026-12-17 (Phase 4 Full-Stack Integration)

### Added
- Express same-origin static serving untuk `client/` di `server/src/app.js`.
- Centralized Fetch API client (`client/js/services/apiClient.js`) dengan `credentials: 'same-origin'`, header `X-CSRF-Token`, dan callback penanganan sesi kedaluwarsa (`401`).
- Loading states dan pencegahan duplicate submission pada form auth, modal tugas, toggle status, hapus tugas, dan logout.
- Full-stack E2E integration test (`server/tests/fullstack.e2e.test.mjs`).

### Changed
- Migrasi `authService.js`, `taskService.js`, `store.js`, dan seluruh UI view dari `localStorage` ke PostgreSQL REST API (`/api/auth/*`, `/api/courses`, `/api/tasks/*`).
- Menghapus kredensial admin hardcoded dan autentikasi lokal tanpa menyentuh data `localStorage` lama.

## [Unreleased] - Phase 2 Backend & Database Foundation

### Added
- Fondasi backend modular di `server/` menggunakan Node.js, Express, PostgreSQL (`pg`), `dotenv`, dan native ES Modules.
- Endpoint `GET /api/health` dengan pemeriksaan konektivitas connection pool PostgreSQL.
- SQL migrations berversi (`001_create_users.sql`, `002_create_courses.sql`, `003_create_tasks.sql`) dengan UUID PK, foreign keys, constraints, indexes, `DATE` deadline, `TIMESTAMPTZ`, dan case-insensitive unique username.
- Migration runner (`server/src/db/migrate.js`) dan seeder 9 mata kuliah preset (`server/src/db/seed.js`) tanpa kredensial admin hardcoded.
- Dokumentasi `docs/DATABASE.md` (setup & ERD) dan `docs/API_CONTRACT.md`, serta automated backend foundation tests di `server/tests/foundation.test.mjs`.

## [0.2.0] - 2026-12-17

### Added
- Struktur frontend modular berbasis native ES Modules di direktori `client/` (`index.html`, `css/styles.css`, `js/main.js`, `config/`, `state/`, `services/`, `ui/`, `utils/`).
- Standardisasi repositori: `README.md`, `AGENTS.md`, `CHANGELOG.md`, `.gitignore`, dan dokumentasi di `docs/`.
- Konfirmasi penghapusan tugas sebelum data dihapus.
- Pemulihan data `localStorage` rusak secara non-destruktif dengan cadangan otomatis (`*_corrupted_backup`).
- Pemeriksaan kepemilikan (`canAccessTask`) secara konsisten pada operasi baca/ubah/hapus/toggle tugas (pengaman sementara sisi client).

### Changed
- Mengganti seluruh inline event handler (`onclick`, `onsubmit`, `oninput`) dengan `addEventListener` dan event delegation.
- Memperbaiki perhitungan selisih hari deadline agar berbasis tanggal kalender lokal (timezone-safe untuk UTC+7, UTC+8, UTC+9).
- Memperbaiki counter jumlah mata kuliah agar dihitung dinamis dari `MATKUL_LIST.length`.
- Memperbaiki generator ID tugas menggunakan `crypto.randomUUID()` dengan fallback tahan bentrokan sambil tetap kompatibel dengan ID lama (`task-*`).
- Menghapus penyimpanan field `password` dari objek sesi `task_app_session`.

### Fixed
- Kerentanan XSS pada `showToast()` dengan mengganti `innerHTML` menjadi `textContent`.
- `escapeHtml()` kini aman menerima nilai `null` dan `undefined`.
- Reset filter mata kuliah, filter status, input pencarian, modal, dan form auth saat pengguna logout.

### Removed
- Menghapus file prototipe monolithic `tugasKuliah.html` untuk mencegah duplikasi entry point.

## [0.1.0] - Initial Prototype

### Added
- Prototipe awal aplikasi manajemen tugas kuliah dalam satu file (`tugasKuliah.html`) dengan fitur auth client-side, CRUD tugas, filter 9 mata kuliah, statistik dashboard, dan penyimpanan `localStorage`.
