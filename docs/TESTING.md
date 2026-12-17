# Testing Guide — VinTask

Dokumen ini menjelaskan strategi pengujian ringan untuk VinTask `v0.2.0` tanpa menambahkan dependency npm eksternal.

## 1. Automated Unit & Logic Tests (Node.js Built-in Test Runner)
Modul non-DOM (`utils/date.js`, `utils/sanitize.js`, `services/storage.js`, `services/authService.js`, `services/taskService.js`, dan `ui/toast.js` dengan mock DOM) diuji langsung menggunakan Node.js built-in test runner tanpa library tambahan:

```bash
node --test tests/vintask.test.mjs
```

Cakupan pengujian meliputi:
- Login valid & tidak valid (case-insensitive username).
- Registrasi akun baru & pencegahan username duplikat.
- Session restoration & penanganan sesi korup.
- Operasi CRUD tugas (create, update, toggle status, delete) & preservasi ID lama.
- Pembatasan kepemilikan (`canAccessTask`) antara `admin` dan `user`.
- Kombinasi pencarian, filter mata kuliah, dan filter status.
- Perhitungan deadline pada zona waktu **UTC+7**, **UTC+8**, dan **UTC+9** untuk kondisi *today*, *tomorrow*, *overdue*, dan *completed*.
- Penanganan data `localStorage` rusak (total & parsial) tanpa menghapus cadangan data (`*_corrupted_backup`).
- Reset filter dan state sesi saat logout.
- Sanitasi teks (`escapeHtml`) untuk payload XSS, `null`, dan `undefined`.

## 2. Manual Browser & Responsive Regression Checklist
Jalankan aplikasi melalui local HTTP server (`python -m http.server 8000 --directory client`) lalu verifikasi di browser:
1. Halaman login & register tampil dengan tema dark glassmorphism tanpa error di Console.
2. Login menggunakan `Admin` / `123` menampilkan seluruh tugas dan badge `Admin (Akses Luas)`.
3. Daftar akun mahasiswa baru, buat tugas baru, pastikan hanya tugas milik akun tersebut yang tampil.
4. Uji pencarian + filter mata kuliah + filter status secara bersamaan.
5. Uji edit tugas, toggle status, dan konfirmasi hapus tugas (klik Batal tidak menghapus; klik OK menghapus).
6. Uji pembuatan tugas atau akun dengan karakter HTML (mis. `<img src=x onerror=alert(1)>`) dan pastikan dirender sebagai teks biasa tanpa eksekusi script.
7. Uji Logout dan pastikan filter, pencarian, serta form login kembali bersih.
8. Uji tata letak responsif pada viewport Mobile (`375px`) dan Desktop (`1280px+`).
