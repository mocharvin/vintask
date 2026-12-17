# Architecture — VinTask (`v0.5.0` Full-Stack)

## Gambaran Umum
VinTask `v0.5.0` menggunakan arsitektur **Same-Origin Full-Stack**: Express (`server/`) melayani REST API (`/api/*`) sekaligus file statis Vanilla ES Modules (`client/`). Seluruh autentikasi, sesi (`HttpOnly` cookie + `sessions` table), katalog mata kuliah, dan CRUD tugas dikelola oleh PostgreSQL.

## Aliran Request
`client/js/ui/*` -> `client/js/services/{authService,taskService}.js` -> `client/js/services/apiClient.js` (`credentials: 'same-origin'`, `X-CSRF-Token`) -> `server/src/app.js` -> PostgreSQL.

## Diagram Aliran Dependensi (Acyclic / Tanpa Circular Dependency)

```text
main.js
 ├── services/authService.js ──> services/storage.js, state/store.js, utils/sanitize.js
 ├── services/taskService.js ──> services/storage.js, state/store.js, utils/date.js, utils/sanitize.js
 ├── ui/authView.js          ──> services/authService.js, ui/toast.js
 ├── ui/modalView.js         ──> config/courses.js, state/store.js, services/taskService.js, ui/toast.js
 ├── ui/dashboardView.js     ──> config/courses.js, state/store.js, services/taskService.js,
 │                               utils/date.js, utils/sanitize.js, ui/toast.js, ui/modalView.js
 └── ui/toast.js             ──> (DOM only)
```

## Tanggung Jawab Layer

| Layer | File | Tanggung Jawab |
|---|---|---|
| Entry Point | `client/index.html`, `client/js/main.js` | Markup struktur UI, bootstrap aplikasi, inisialisasi storage & sesi. |
| Styling | `client/css/styles.css` | Custom glassmorphism, input focus ring, glow effect, dan scrollbar. |
| Config | `client/js/config/courses.js` | Daftar 9 mata kuliah preset (`MATKUL_LIST`) dan helper `getCourseById()`. |
| State | `client/js/state/store.js` | Single source of truth in-memory untuk `users`, `tasks`, `currentUser`, dan filter aktif. |
| Services | `client/js/services/storage.js` | Wrapper `localStorage` aman dengan `try/catch`, partial recovery, dan backup non-destruktif (`*_corrupted_backup`). |
| Services | `client/js/services/authService.js` | Login, registrasi, restorasi sesi, dan logout berbasis `localStorage`. |
| Services | `client/js/services/taskService.js` | CRUD tugas, filter kombinasi, statistik dashboard, generator ID, dan ownership check sementara. |
| UI Views | `client/js/ui/*.js` | Rendering DOM, event listener (`addEventListener` & event delegation), serta notifikasi toast aman. |
| Utilities | `client/js/utils/date.js`, `sanitize.js` | Kalkulasi kalender lokal timezone-safe dan escaping HTML yang null-safe. |

## Model Data (`localStorage`)

- `task_app_users`: `Array<{ username: string, password: string, name: string, role: 'admin' | 'user' }>`
- `task_app_tasks`: `Array<{ id: string, title: string, matkulId: string, deadline: string, desc: string, status: 'TODO' | 'IN_PROGRESS' | 'DONE', createdBy: string }>`
- `task_app_session`: `{ username: string, name: string, role: 'admin' | 'user' }`

## Catatan Keamanan Arsitektur
Autentikasi (`authService.js`) dan pemeriksaan kepemilikan (`canAccessTask` di `taskService.js`) adalah **pengaman sementara sisi client**. Karena seluruh kode dan `localStorage` dapat dimodifikasi oleh pengguna di browser, validasi keamanan sesungguhnya wajib dipindahkan ke sisi server pada fase Backend & Authentication.
