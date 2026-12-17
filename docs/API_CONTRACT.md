# API Contract — VinTask Backend (Phase 3)

Base URL lokal: `http://localhost:3000/api`
Format payload: `application/json`

## Mekanisme Keamanan
- **Password Hashing:** Argon2id (`argon2`). `password_hash` tidak pernah dikembalikan pada response API.
- **Session:** Disimpan di PostgreSQL (`sessions.token_hash` SHA-256) dan dikirim via cookie `HttpOnly` (`vintask_session`, `SameSite=Lax`).
- **CSRF Protection:** Cookie `vintask_csrf` (double-submit) wajib dikirim ulang melalui header `X-CSRF-Token` pada seluruh request state-changing terautentikasi (`POST /api/auth/logout`, `POST/PUT/PATCH/DELETE /api/tasks*`).
- **Rate Limiting:** `POST /api/auth/login` dibatasi sliding-window rate limiter (`429 Too Many Requests` + `Retry-After`).

## 1. Health
- `GET /api/health` -> `200 OK` (`database.status: "connected"`) atau `503 Service Unavailable` (`"disconnected"`).

## 2. Authentication (`/api/auth`)
- `POST /api/auth/register` — Body: `{ username, name, password }`. Selalu menetapkan `role: "user"`. Response `201 Created` `{ user }` + set cookie sesi & CSRF (`409` jika username sudah ada, case-insensitive).
- `POST /api/auth/login` — Body: `{ username, password }`. Memverifikasi Argon2id, melakukan rotasi sesi jika sesi lama ada, set cookie sesi & CSRF. Response `200 OK` `{ user }` (`401` jika salah, `429` jika melebihi rate limit).
- `POST /api/auth/logout` — Memerlukan sesi + `X-CSRF-Token`. Menghapus sesi dari PostgreSQL dan membersihkan cookie. Response `200 OK`.
- `GET /api/auth/me` — Memerlukan sesi. Response `200 OK` `{ user }`.

## 3. Courses (`/api/courses`)
- `GET /api/courses` — Memerlukan sesi. Response `200 OK` `{ courses: [...] }`.

## 4. Protected Tasks (`/api/tasks`)
- `GET /api/tasks?courseId=&status=&search=` — Memerlukan sesi. `user` hanya melihat miliknya; `admin` melihat seluruh tugas.
- `POST /api/tasks` — Memerlukan sesi + `X-CSRF-Token`. Body: `{ title, courseId, deadline (YYYY-MM-DD), status?, description? }`. Response `201 Created` `{ task }`.
- `PUT /api/tasks/:id` — Memerlukan sesi + `X-CSRF-Token` + ownership/`admin`. Response `200 OK` `{ task }`.
- `PATCH /api/tasks/:id/status` — Memerlukan sesi + `X-CSRF-Token` + ownership/`admin`. Body: `{ status }`. Response `200 OK` `{ task }`.
- `DELETE /api/tasks/:id` — Memerlukan sesi + `X-CSRF-Token` + ownership/`admin`. Response `200 OK` `{ deleted: true, id }`.
