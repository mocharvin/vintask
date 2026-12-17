# Database Setup & ERD — VinTask (Phase 2)

VinTask menggunakan **PostgreSQL** dengan SQL migrations berversi (tanpa ORM) di `server/migrations/`.

## 1. Prasyarat
- Node.js 20+ (native ES Modules)
- PostgreSQL 14+ (ekstensi `pgcrypto` untuk `gen_random_uuid()`)

## 2. Konfigurasi Environment (Non-Superuser & Test DB Terisolasi)
1. Salin `server/.env.example` menjadi `server/.env`:
   ```bash
   cp server/.env.example server/.env
   ```
2. Gunakan role non-superuser khusus aplikasi (mis. `vintask_app`) untuk `DATABASE_URL` / `PGUSER`, bukan `postgres`.
3. Untuk menjalankan integration test destruktif, atur `TEST_DATABASE_URL` yang mengarah ke database terisolasi berakhiran `_test`/`-test` (mis. `vintask_test`) dengan role khusus uji (mis. `vintask_test_app`). Test runner memverifikasi `current_database()` dan `current_user` sebelum mengeksekusi SQL destruktif.
4. File `.env` sudah masuk `.gitignore` dan **tidak boleh** di-commit ke Git.

## 3. Membuat Database, Migrasi & Seeding
```bash
# Buat database lokal (contoh via psql)
createdb vintask

# Instal dependency backend
npm install --prefix server

# Jalankan seluruh SQL migration berversi
npm run migrate --prefix server

# Seed 9 mata kuliah preset (tanpa akun admin hardcoded)
npm run seed --prefix server
```

## 4. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ TASKS : creates
    COURSES ||--o{ TASKS : categorizes

    USERS {
        uuid id PK
        varchar username "UNIQUE (case-insensitive via LOWER(username))"
        varchar name
        text password_hash
        varchar role "CHECK (admin | user)"
        timestamptz created_at
        timestamptz updated_at
    }

    COURSES {
        uuid id PK
        varchar slug "UNIQUE"
        varchar name
        varchar code "UNIQUE"
        varchar color
        varchar badge
        timestamptz created_at
        timestamptz updated_at
    }

    TASKS {
        uuid id PK
        uuid user_id FK "ON DELETE CASCADE"
        uuid course_id FK "ON DELETE RESTRICT"
        varchar title
        text description
        date deadline
        varchar status "CHECK (TODO | IN_PROGRESS | DONE)"
        timestamptz created_at
        timestamptz updated_at
    }
```

## 5. Daftar Migrasi Berversi (`server/migrations/`)
1. `001_create_users.sql`: Tabel `users` (UUID PK, `CHECK (role IN ('admin', 'user'))`, `TIMESTAMPTZ`, unique index `LOWER(username)`).
2. `002_create_courses.sql`: Tabel `courses` (UUID PK, `slug` & `code` unik, `TIMESTAMPTZ`).
3. `003_create_tasks.sql`: Tabel `tasks` (UUID PK, FK ke `users` & `courses`, `deadline DATE`, `status CHECK`, `TIMESTAMPTZ`, dan index performa query).

## 6. Kebijakan Keamanan Seeding
Seeder (`server/src/db/seed.js`) **hanya** mengisi 9 mata kuliah preset secara idempoten (`ON CONFLICT (slug) DO UPDATE`). Tidak ada akun atau password admin yang di-hardcode di migration maupun seeder.
