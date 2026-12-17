# Project Overview — VinTask

## Latar Belakang
**VinTask** adalah aplikasi web manajemen tugas kuliah yang dirancang khusus untuk membantu mahasiswa Informatika mencatat, mengelompokkan, dan memantau tenggat waktu tugas dari berbagai mata kuliah dalam satu dashboard yang bersih dan responsif.

## Tujuan Proyek
1. Menyediakan antarmuka yang cepat dan mudah digunakan untuk mengelola daftar tugas akademik.
2. Menjadi proyek pembelajaran rekayasa perangkat lunak kolaboratif bagi dua mahasiswa Informatika menggunakan alur kerja Git modern dan bantuan AI coding agents.
3. Berkembang secara bertahap dari prototipe frontend modular (`v0.2.0`) menjadi aplikasi full-stack yang aman dan maintainable.

## Ruang Lingkup Saat Ini (`v0.2.0`)
- **Frontend Modular:** Vanilla HTML5, CSS3, Tailwind CSS (CDN), Lucide Icons (CDN), dan JavaScript ES Modules di folder `client/`.
- **Penyimpanan Data:** Browser `localStorage` dengan kompatibilitas penuh terhadap key prototipe awal (`task_app_users`, `task_app_tasks`, `task_app_session`).
- **Fitur Aktif:**
  - Login, Register, Logout, dan Session Restoration.
  - Perbedaan tampilan `admin` (melihat semua tugas) dan `user` (melihat tugas pribadi).
  - 9 mata kuliah preset dengan counter dinamis.
  - CRUD tugas (Tambah, Edit, Ubah Status, Hapus dengan konfirmasi).
  - Pencarian + filter kombinasi (mata kuliah & status).
  - Indikator deadline berbasis tanggal lokal.
  - Notifikasi toast yang aman dari XSS.

## Batasan Saat Ini
- Belum memiliki backend server maupun database terpusat.
- Data tersimpan lokal per browser/perangkat.
- Autentikasi dan otorisasi saat ini bersifat prototipe di sisi client dan bukan pengaman produksi.
