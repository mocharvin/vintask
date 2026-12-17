# API Contract — VinTask Backend

Base URL lokal: `http://localhost:3000/api`
Format payload: `application/json`

## 1. Endpoint Aktif (Phase 2 — Foundation)

### `GET /api/health`
Memeriksa status layanan backend dan konektivitas connection pool PostgreSQL.

- **Response `200 OK` (Database terhubung):**
```json
{
  "status": "ok",
  "service": "vintask-api",
  "timestamp": "2026-12-17T04:30:00.000Z",
  "database": {
    "status": "connected",
    "latencyMs": 4
  }
}
```

- **Response `503 Service Unavailable` (Database tidak terjangkau):**
```json
{
  "status": "degraded",
  "service": "vintask-api",
  "timestamp": "2026-12-17T04:30:00.000Z",
  "database": {
    "status": "disconnected"
  }
}
```

### Error Format Standar (`404` / `500`)
```json
{
  "error": "Not Found",
  "message": "Route GET /api/unknown not found"
}
```

## 2. Endpoint Terencana (Phase 3 & 4 — Belum Diimplementasikan)
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Courses:** `GET /api/courses`
- **Tasks:** `GET /api/tasks`, `POST /api/tasks`, `PUT /api/tasks/:id`, `PATCH /api/tasks/:id/status`, `DELETE /api/tasks/:id`
