# AGENTS.md — Persistent Guidelines for AI Coding Agents

Dokumen ini berisi instruksi permanen bagi seluruh AI coding agents yang bekerja pada repositori **VinTask**.

## 1. Project Purpose & Current Architecture

- **VinTask** adalah aplikasi web manajemen tugas kuliah yang dikembangkan secara kolaboratif oleh dua mahasiswa Informatika.
- **Arsitektur saat ini (`v0.2.0`):** Modular Vanilla Frontend di direktori `client/` menggunakan HTML5, CSS3, Tailwind CSS (CDN), Lucide Icons (CDN), dan native JavaScript ES Modules (`type="module"`).
- Penyimpanan data saat ini menggunakan `localStorage` melalui layer abstraksi `client/js/services/storage.js` dengan key yang harus dipertahankan kompatibilitasnya: `task_app_users`, `task_app_tasks`, dan `task_app_session`.
- Backend dan database **belum** diimplementasikan pada fase ini.

## 2. Separation of Concerns

Hormati batas tanggung jawab antar layer di `client/js/`:
- `config/`: Konstanta dan konfigurasi statis (contoh: `courses.js`). Tidak boleh mengakses DOM atau `localStorage`.
- `utils/`: Fungsi murni (pure functions) seperti kalkulasi tanggal (`date.js`) dan sanitasi teks (`sanitize.js`).
- `state/`: Penyimpanan state in-memory (`store.js`). Tidak boleh mengakses DOM secara langsung.
- `services/`: Logika bisnis dan persistensi data (`storage.js`, `authService.js`, `taskService.js`). Tidak boleh memanipulasi DOM secara langsung.
- `ui/`: Rendering DOM, event binding (`addEventListener` / event delegation), dan interaksi pengguna (`authView.js`, `dashboardView.js`, `modalView.js`, `toast.js`).
- `main.js`: Bootstrap aplikasi dan penghubung antar modul UI dan service.

**Dilarang** membuat circular dependencies antar modul.

## 3. Coding Conventions

- Gunakan native ES Modules (`import`/`export`) dengan ekstensi `.js` eksplisit.
- Gunakan `addEventListener` dan event delegation; **jangan** tambahkan inline event handler (`onclick`, `onsubmit`, `oninput`) di HTML.
- Gunakan nama fungsi dan variabel yang deskriptif dalam bahasa Inggris; teks UI tetap dalam bahasa Indonesia yang konsisten dengan aplikasi.
- Jaga agar fungsi tetap ringkas, jelas, dan mudah dibaca tanpa over-engineering.

## 4. Security Requirements

- **Anti-XSS:** Jangan pernah memasukkan data input pengguna ke `innerHTML` tanpa sanitasi melalui `escapeHtml()`. Untuk teks biasa (seperti toast notification), gunakan `textContent`.
- **Storage Safety:** Selalu akses `localStorage` melalui `client/js/services/storage.js` agar data rusak tidak menyebabkan crash atau kehilangan data secara diam-diam.
- **Transparansi Keamanan:** Selalu nyatakan secara jelas bahwa autentikasi dan otorisasi berbasis `localStorage` di sisi client **bukan keamanan tingkat produksi** dan hanya bersifat sementara sampai backend diimplementasikan.
- **Secrets:** Jangan pernah menaruh API key, kredensial produksi, atau file `.env` ke dalam repositori Git.

## 5. Git Workflow & Branch Rules

- **Dilarang keras** melakukan commit atau push langsung ke branch `main`.
- Bekerja hanya pada feature branch milik developer (format: `<nama-dev>/<deskripsi-singkat>`).
- Jangan gunakan perintah Git destruktif (`git reset --hard`, `git push --force`, `git clean -fd`) tanpa persetujuan eksplisit.
- Jangan menimpa perubahan developer lain yang tidak terkait dengan tugas saat ini.
- **Jangan** commit atau push secara otomatis tanpa persetujuan eksplisit dari developer.

## 6. Restrictions

- **Dilarang** bermigrasi ke framework lain (React, Vue, Angular, Svelte, dll.) tanpa persetujuan arsitektur eksplisit.
- **Dilarang** menambahkan npm dependencies yang tidak diperlukan.
- **Dilarang** melakukan redesign UI atau mengubah fitur yang sudah berjalan di luar scope tugas.
- **Dilarang** membuat entry point duplikat untuk aplikasi yang aktif.

## 7. Testing, Diff Review & Documentation

- Pertahankan seluruh fitur yang sudah ada (regression-free).
- Jalankan pengujian yang relevan sebelum melaporkan tugas selesai. Bedakan dengan jujur antara pengujian yang benar-benar dijalankan dan yang tidak dapat dijalankan; **jangan pernah mengarang hasil tes**.
- Selalu tinjau `git status` dan `git diff` sebelum menyelesaikan pekerjaan.
- Perbarui `CHANGELOG.md` dan dokumen di `docs/` setiap kali ada perubahan arsitektur atau fitur yang signifikan.
