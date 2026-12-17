# Contributing & Collaborative Git Workflow

Panduan kolaborasi untuk dua developer yang bekerja bersama menggunakan bantuan AI coding agents.

## Aturan Branching
1. `main` adalah branch stabil. **Dilarang push atau commit langsung ke `main`.**
2. Setiap tugas dikerjakan di branch terpisah dengan format:
   - `<nama-dev>/<deskripsi-singkat>` (contoh: `wildan/project-setup`, `arvin/api-contract`).
3. Satu branch hanya mencakup satu tujuan yang jelas dan terukur.

## Pembagian Area Kerja
- Sepakati modul yang dikerjakan sebelum memulai coding agar meminimalkan merge conflict (misalnya satu developer di `client/js/ui/`, developer lain di `client/js/services/` atau `docs/`).
- Perubahan pada file bersama (`client/index.html`, `client/js/main.js`) perlu dikomunikasikan lebih dulu.

## Format Commit (Conventional Commits)
Gunakan prefix yang jelas:
- `feat:` penambahan fitur baru
- `fix:` perbaikan bug
- `refactor:` perbaikan struktur kode tanpa mengubah perilaku
- `docs:` perubahan dokumentasi
- `test:` penambahan atau perbaikan pengujian
- `chore:` tugas pemeliharaan repositori

## Penggunaan AI Coding Agents
1. Pastikan AI agent membaca `AGENTS.md` sebelum mulai memodifikasi kode.
2. Selalu periksa `git diff` secara manual sebelum melakukan commit.
3. Jangan menerima kode yang menambahkan dependency baru atau mengubah arsitektur di luar kesepakatan.

## Pull Request Checklist
- [ ] Perubahan berada di feature branch (bukan `main`).
- [ ] Tidak ada file rahasia (`.env`, API key, password produksi) yang ikut ter-commit.
- [ ] Seluruh fitur lama tetap berjalan (cek `docs/TESTING.md`).
- [ ] Sudah ditinjau oleh rekan tim sebelum di-merge ke `main`.
