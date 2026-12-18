# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

Nama/NIM   : Intan Rhevita Arselina Suryana/105224009
Repositori : 105224009_Veylora

## 1. Daftar Endpoint

- Tabel: metode, path, kebutuhan (ID di `docs/kebutuhan.md`), kode status yang mungkin. Minimal lima endpoint.

  Pada branch `praktikum-pemweb` saat ini, berkas `docs/kebutuhan.md` belum tersedia di repositori sehingga kolom kebutuhan diisi berdasarkan kebutuhan fungsional aktual pada model `User` dan `UserSettings` di `prisma/schema.prisma`. Berikut adalah enam endpoint yang diimplementasikan di bawah `/api/v1` (metode `PUT` tidak diimplementasikan):

| No. | Metode | Path | Kebutuhan yang Dilayani | Kode Status yang Mungkin |
|---|---|---|---|---|
| 1 | `GET` | `/api/v1/users` | Menampilkan daftar pengguna dengan filter `search`, `notifications`, serta paginasi (`page`, `limit`). | `200`, `422`, `500` |
| 2 | `POST` | `/api/v1/users` | Menambahkan pengguna baru beserta relasi `UserSettings` dan mengembalikan header `Location`. | `201`, `400`, `409`, `422`, `500` |
| 3 | `GET` | `/api/v1/users/[id]` | Menampilkan detail satu pengguna berdasarkan ID (tanpa `passwordHash`). | `200`, `404`, `422`, `500` |
| 4 | `PATCH` | `/api/v1/users/[id]` | Memperbarui sebagian field `User` dan/atau `UserSettings` (minimal satu field wajib diisi). | `200`, `400`, `404`, `409`, `422`, `500` |
| 5 | `DELETE` | `/api/v1/users/[id]` | Menghapus data pengguna berdasarkan ID dan mengembalikan respons kosong tanpa body. | `204`, `404`, `409`, `422`, `500` |
| 6 | `GET` | `/api/v1/users/[id]/settings` | Mengambil resource berelasi `UserSettings` milik pengguna berdasarkan ID pengguna. | `200`, `404`, `422`, `500` |

## 2. Implementasi Route Handler dan Validasi

- Struktur folder `app/api/v1` dan isi `lib/api/problem.ts`

  Struktur folder Route Handler API v1 pada proyek Veylora:

  ```text
  app/api/v1/
  └── users/
      ├── route.ts                 # GET (koleksi + paginasi) dan POST (buat pengguna)
      └── [id]/
          ├── route.ts             # GET (detail), PATCH (parsial), DELETE (hapus)
          └── settings/
              └── route.ts         # GET (relasi UserSettings milik User)
  ```

  Helper Problem Details (RFC 9457) pada repositori ini disimpan di `lib/api/problem-details.ts` (menggantikan penamaan contoh `lib/api/problem.ts`). Berkas ini mengekspor fungsi pembentuk respons berheader `Content-Type: application/problem+json`:
  - `problemResponse(problem, headers?)`: membungkus objek `ProblemDetails` (`type`, `title`, `status`, `detail`, `instance?`, `errors?`) ke `NextResponse.json` dengan header `Content-Type: application/problem+json`.
  - `badRequestProblem(detail, instance)`: menghasilkan status `400 Bad Request`.
  - `validationProblem(error, instance, detail)`: memetakan `ZodError.issues` ke field `errors` dan menghasilkan status `422 Unprocessable Content`.
  - `notFoundProblem(detail, instance)`: menghasilkan status `404 Not Found`.
  - `conflictProblem(detail, instance)`: menghasilkan status `409 Conflict`.
  - `internalServerProblem(detail, instance)`: menghasilkan status `500 Internal Server Error`.
  - `parseJsonBody(request, instance)` dan `parseRouteId(params, schema, instance)`: helper untuk mem-parse JSON secara aman (`400` jika rusak) serta meng-`await params` (Next.js 16) dan memvalidasi ID (`422` jika format tidak valid).

- Skema Zod yang dipakai (body, parameter path, parameter kueri)

  Seluruh skema validasi didefinisikan di `lib/schemas/v1-user-schema.ts`:
  - **Parameter path (`userIdParamSchema`)**: `z.string().trim().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/)`, menyesuaikan tipe ID `String @id @default(cuid())` pada `prisma/schema.prisma`.
  - **Parameter kueri (`listUsersQuerySchema`)**: `page` (`z.coerce.number().int().min(1).default(1)`), `limit` (`z.coerce.number().int().min(1).max(50).default(10)`), `search` (`z.string().trim().max(100).optional()`), dan `notifications` (`z.stringbool().optional()`).
  - **Body `POST` (`createUserSchema`)**: `username` (3–30 karakter `[a-zA-Z0-9_]+`), `password` (8–72 karakter), `displayName` opsional (1–50 karakter), dan `notifications` (`boolean`, default `false`).
  - **Body `PATCH` (`updateUserSchema`)**: seluruh field (`username`, `displayName` nullable, `notifications`) bersifat opsional, disertai `.refine(...)` agar minimal satu field terisi (menolak body kosong `{}`).

- Aturan pemetaan hasil ke kode status (kapan 400, 404, 409, 422)

| Kode Status | Kondisi Pemicu pada Route Handler |
|---|---|
| `400 Bad Request` | Body permintaan bukan JSON yang valid sehingga `await request.json()` gagal di dalam `parseJsonBody`. |
| `404 Not Found` | `prisma.user.findUnique` mengembalikan `null`, relasi `user.settings` belum ada, atau Prisma melempar `PrismaClientKnownRequestError` kode `P2025` pada `PATCH`/`DELETE`. |
| `409 Conflict` | Prisma melempar `P2002` (duplikasi `username` unik pada `POST`/`PATCH`) atau `P2003` (pelanggaran foreign key constraint saat `DELETE`). |
| `422 Unprocessable Content` | JSON/parameter dapat dibaca secara sintaks, tetapi gagal melewati validasi Zod pada query (`listUsersQuerySchema`), path `id` (`userIdParamSchema`), atau body (`createUserSchema`, `updateUserSchema`, atau batas 72 byte `bcryptjs`). |

## 3. Format Galat Problem Details

- Contoh respons lengkap (header dan body) untuk 400, 404, 409, dan 422.

  Berikut adalah respons aktual dari server lokal dengan header wajib `content-type: application/problem+json`:

  **1. `400 Bad Request` (Body bukan JSON valid):**
  ```http
  HTTP/1.1 400 Bad Request
  content-type: application/problem+json

  {
    "type": "https://veylora.local/problems/bad-request",
    "title": "Bad Request",
    "status": 400,
    "detail": "Format body bukan JSON yang valid.",
    "instance": "/api/v1/users"
  }
  ```

  **2. `404 Not Found` (Resource tidak ditemukan):**
  ```http
  HTTP/1.1 404 Not Found
  content-type: application/problem+json

  {
    "type": "https://veylora.local/problems/not-found",
    "title": "Not Found",
    "status": 404,
    "detail": "Pengguna dengan ID 'nonexistent123' tidak ditemukan.",
    "instance": "/api/v1/users/nonexistent123"
  }
  ```

  **3. `409 Conflict` (Konflik data unik `username`):**
  ```http
  HTTP/1.1 409 Conflict
  content-type: application/problem+json

  {
    "type": "https://veylora.local/problems/conflict",
    "title": "Conflict",
    "status": 409,
    "detail": "Username sudah digunakan.",
    "instance": "/api/v1/users"
  }
  ```

  **4. `422 Unprocessable Content` (Validasi Zod gagal):**
  ```http
  HTTP/1.1 422 Unprocessable Entity
  content-type: application/problem+json

  {
    "type": "https://veylora.local/problems/validation-error",
    "title": "Unprocessable Content",
    "status": 422,
    "detail": "Data pengguna tidak valid.",
    "instance": "/api/v1/users",
    "errors": {
      "username": ["Username minimal 3 karakter."],
      "password": ["Password minimal 8 karakter."]
    }
  }
  ```

## 4. Spesifikasi OpenAPI

- Tautan `docs/api/openapi.yaml`

  Spesifikasi OpenAPI 3.1.0 lengkap tersedia di [docs/api/openapi.yaml](../api/openapi.yaml), dan dokumentasi HTML hasil build Redoc tersedia di [docs/api/index.html](../api/index.html).

- Keluaran `npx @redocly/cli lint` (tanpa galat)

  ```text
  $ npx --yes @redocly/cli lint docs/api/openapi.yaml
  validating docs\api\openapi.yaml...
  docs\api\openapi.yaml: validated in 44ms

  Woohoo! Your API description is valid. 🎉
  ```

- Selisih yang ditemukan antara spesifikasi dan kode, beserta perbaikannya

  1. **Peringatan `info-license-strict` pada Redocly**: Pada draf awal `docs/api/openapi.yaml`, objek `info.license` hanya mencantumkan `name: MIT` tanpa `identifier` atau `url`, sehingga memicu 1 warning saat lint. Diperbaiki dengan menambahkan `identifier: MIT` sehingga lolos validasi tanpa error maupun warning.
  2. **Representasi tipe nullable pada OpenAPI 3.1.0**: Field `displayName` dan `settings` pada respons Prisma dapat bernilai `null`. Alih-alih memakai `nullable: true` (sintaks OpenAPI 3.0), spesifikasi diperbarui menggunakan sintaks OpenAPI 3.1.0 (`type: ["string", "null"]` dan `oneOf` dengan `type: "null"`) serta menambahkan `minProperties: 1` pada `UpdateUserRequest` agar selaras dengan `.refine()` di `updateUserSchema`.

## 5. Hasil Pengujian Manual

- Tabel minimal 12 kasus uji: No, permintaan, status harapan, status aktual, lulus/gagal

  Pengujian dijalankan langsung menggunakan `curl.exe -s -i` ke server lokal `http://localhost:3000` dengan menyertakan cookie sesi `veylora_session` hasil `POST /api/register` (sesuai aturan `proxy.ts`):

| No. | Permintaan | Status Harapan | Status Aktual | Lulus/Gagal |
|---|---|---|---|---|
| 1 | `GET /api/v1/users?page=1&limit=5` | `200` | `200 OK` | Lulus |
| 2 | `GET /api/v1/users?search=doktek&notifications=false` | `200` | `200 OK` | Lulus |
| 3 | `GET /api/v1/users?limit=50` | `200` | `200 OK` | Lulus |
| 4 | `GET /api/v1/users?limit=100` (melebihi batas maks. 50) | `422` | `422 Unprocessable Entity` | Lulus |
| 5 | `GET /api/v1/users?notifications=abc` (boolean tidak valid) | `422` | `422 Unprocessable Entity` | Lulus |
| 6 | `POST /api/v1/users` dengan body `{bad json` | `400` | `400 Bad Request` | Lulus |
| 7 | `POST /api/v1/users` dengan body `{"username":"a","password":"12"}` | `422` | `422 Unprocessable Entity` | Lulus |
| 8 | `POST /api/v1/users` dengan payload dummy valid | `201` (+ header `Location`) | `201 Created` (`location: /api/v1/users/cmx4p31890002uwph7p1lbs38`) | Lulus |
| 9 | `POST /api/v1/users` dengan `username` duplikat | `409` | `409 Conflict` | Lulus |
| 10 | `GET /api/v1/users/cmx4p31890002uwph7p1lbs38` (ID valid) | `200` | `200 OK` | Lulus |
| 11 | `GET /api/v1/users/invalid!id` (format ID tidak valid) | `422` | `422 Unprocessable Entity` | Lulus |
| 12 | `GET /api/v1/users/nonexistent123` (ID tidak ditemukan) | `404` | `404 Not Found` | Lulus |
| 13 | `PATCH /api/v1/users/cmx4p31890002uwph7p1lbs38` dengan body `{}` | `422` | `422 Unprocessable Entity` | Lulus |
| 14 | `PATCH /api/v1/users/nonexistent123` (`P2025`) | `404` | `404 Not Found` | Lulus |
| 15 | `GET /api/v1/users/cmx4p31890002uwph7p1lbs38/settings` | `200` | `200 OK` | Lulus |
| 16 | `PUT /api/v1/users/cmx4p31890002uwph7p1lbs38` (tidak diimplementasikan) | `405` | `405 Method Not Allowed` | Lulus |

- Persentase kasus lulus (target minimal 90%)

  **16 dari 16 kasus uji lulus (100%)**, melampaui target minimal 90% dan mencakup pengujian status `400`, `404`, `409`, dan `422`.

- Tangkapan layar koleksi Bruno atau Thunder Client, atau keluaran `curl -i`

  ```http
  HTTP/1.1 201 Created
  vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
  content-type: application/json
  location: /api/v1/users/cmx4p31890002uwph7p1lbs38
  Date: Tue, 01 Dec 2026 12:50:23 GMT
  Connection: keep-alive
  Keep-Alive: timeout=5
  Transfer-Encoding: chunked

  {"data":{"id":"cmx4p31890002uwph7p1lbs38","username":"uji_m8_1796129419518","createdAt":"2026-12-01T12:50:23.865Z","updatedAt":"2026-12-01T12:50:23.865Z","settings":{"id":"cmx4p318a0003uwphj5pqn0rn","displayName":"Uji M8","notifications":true}}}
  ```

## 6. Keputusan Teknis dan Kendala

- Alasan memilih 400 vs 422, 409 pada DELETE, dan batas maksimum paginasi.

  1. **Pemilihan `400 Bad Request` vs `422 Unprocessable Content` (RFC 9110 & RFC 9457)**:
     Berdasarkan **RFC 9110** (HTTP Semantics), `400 Bad Request` digunakan ketika permintaan tidak dapat dipahami secara sintaks oleh server (misalnya payload JSON rusak/malformed sehingga `request.json()` gagal). Sebaliknya, `422 Unprocessable Content` digunakan ketika sintaks JSON valid dan dapat di-parse, tetapi isi datanya melanggar aturan semantik atau skema validasi Zod (seperti panjang `username < 3` atau `limit > 50`). Seluruh respons galat dikembalikan dengan format **RFC 9457** (`Content-Type: application/problem+json`) agar klien mendapat struktur galat yang konsisten (`type`, `title`, `status`, `detail`, `instance`, dan `errors`).
  2. **`409 Conflict` pada `DELETE` (RFC 9110)**:
     Pada `prisma/schema.prisma`, relasi `UserSettings` ke `User` memakai `onDelete: Cascade`. Namun, handler `DELETE /api/v1/users/[id]` tetap menangkap kode galat Prisma `P2003` (pelanggaran foreign key) dan memetakannya ke `409 Conflict` sesuai **RFC 9110** (konflik dengan state resource/relasi saat ini) apabila terdapat tabel anak lain dengan aturan `Restrict` yang masih merujuk pada `User`.
  3. **Batas Maksimum Paginasi (`limit <= 50`)**:
     Parameter `limit` dibatasi antara `1` sampai `50` (default `10`) di `listUsersQuerySchema` untuk mencegah kueri berlebih yang membebani memori server, pool koneksi PostgreSQL, dan ukuran payload respons JSON. Kueri `findMany` dan `count` dijalankan dalam satu `prisma.$transaction` agar data dan `meta.total` konsisten.
  4. **Struktur Path & Ketiadaan `PUT`**:
     Endpoint disusun menggunakan kata benda jamak dan hirarki sumber daya (`/api/v1/users`, `/api/v1/users/{id}`, `/api/v1/users/{id}/settings`) dengan prefiks versi `/api/v1`. Sesuai **RFC 9110**, pembaruan parsial menggunakan `PATCH` (dengan aturan minimal 1 field terisi), sedangkan `PUT` tidak diimplementasikan karena penggantian penuh entitas `User` (termasuk `passwordHash`) tidak aman jika diekspos sebagai overwrite penuh.
  5. **Kendala Lingkungan Lokal**:
     - `proxy.ts` melindungi seluruh `/api/*` selain `/api/login` dan `/api/register`, sehingga pengujian `curl` harus menyertakan cookie `veylora_session`.
     - Pada role PostgreSQL lokal `veylora_app` (`DATABASE_URL`), hak akses tabel dibatasi hanya `SELECT` dan `INSERT` sehingga kueri mutasi `UPDATE`/`DELETE` pada record eksisting ditolak oleh PostgreSQL dengan kode `42501: permission denied for table User` sampai hak akses `UPDATE, DELETE` diberikan oleh pemilik basis data.

## 7. Catatan Pemanfaatan AI

- Alat, perintah utama, bagian yang digunakan, dan cara memverifikasinya. Tulis "Tidak menggunakan AI" apabila tidak menggunakan AI

  - **Alat**: Antigravity (asisten pemrograman AI).
  - **Perintah utama**: Inspeksi read-only struktur repository dan `prisma/schema.prisma`, pembuatan skema validasi Zod (`lib/schemas/v1-user-schema.ts`) dan helper RFC 9457 (`lib/api/problem-details.ts`), implementasi Route Handlers (`/api/v1/users`, `/api/v1/users/[id]`, `/api/v1/users/[id]/settings`), penyusunan spesifikasi OpenAPI 3.1.0 (`docs/api/openapi.yaml`), serta penyusunan dokumen teknis `docs/praktikum/modul-08.md`.
  - **Bagian yang digunakan**: Struktur handler Next.js 16 dengan `params: Promise<{ id: string }>`, pemetaan error Prisma (`P2002`, `P2025`, `P2003`) ke Problem Details, definisi `$ref` komponen OpenAPI 3.1.0, dan perancangan tabel uji `curl`.
  - **Cara memverifikasi**:
    1. Membaca ulang seluruh berkas hasil implementasi untuk memastikan tidak ada field/model yang dikarang.
    2. Menjalankan `npx tsc --noEmit` (Exit Code `0`, 0 galat tipe) dan `npm run lint` (Exit Code `0`, 0 errors, 0 warnings).
    3. Menjalankan `npx @redocly/cli lint docs/api/openapi.yaml` (Exit Code `0`, valid tanpa galat) dan `npx @redocly/cli build-docs docs/api/openapi.yaml -o docs/api/index.html` (`298 KiB`).
    4. Menjalankan 16 skenario `curl.exe -s -i` langsung ke server lokal `http://localhost:3000` untuk memeriksa status HTTP aktual, header `Location`, dan header `Content-Type: application/problem+json`.
