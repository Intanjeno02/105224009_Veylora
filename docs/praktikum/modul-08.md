# Dokumen Teknis & Pengujian Modul 8 — RESTful API dengan Route Handlers

Nama/NIM   : Intan Rhevita Arselina Suryana / 105224009  
Repositori : `105224009_Veylora`  
Branch     : `praktikum/modul-08`  

---

## 1. Ringkasan Implementasi `/api/v1`

Implementasi RESTful API v1 dibangun di atas Next.js App Router (`16.4.0`), Prisma ORM (`^7.10.1`), PostgreSQL, Zod (`^4.6.7`), dan standar error **Problem Details (RFC 9457)** (`Content-Type: application/problem+json`).

| No | Operasi | Endpoint | Handler |
|---|---|---|---|
| 1 | `GET` koleksi | `/api/v1/users` | [app/api/v1/users/route.ts](file:///c:/PEMWEB/tugas1/app/api/v1/users/route.ts) |
| 2 | `POST` | `/api/v1/users` | [app/api/v1/users/route.ts](file:///c:/PEMWEB/tugas1/app/api/v1/users/route.ts) |
| 3 | `GET` detail | `/api/v1/users/[id]` | [app/api/v1/users/[id]/route.ts](file:///c:/PEMWEB/tugas1/app/api/v1/users/%5Bid%5D/route.ts) |
| 4 | `PATCH` | `/api/v1/users/[id]` | [app/api/v1/users/[id]/route.ts](file:///c:/PEMWEB/tugas1/app/api/v1/users/%5Bid%5D/route.ts) |
| 5 | `DELETE` | `/api/v1/users/[id]` | [app/api/v1/users/[id]/route.ts](file:///c:/PEMWEB/tugas1/app/api/v1/users/%5Bid%5D/route.ts) |
| 6 | `GET` relasi | `/api/v1/users/[id]/settings` | [app/api/v1/users/[id]/settings/route.ts](file:///c:/PEMWEB/tugas1/app/api/v1/users/%5Bid%5D/settings/route.ts) |

> **Catatan:** Metode `PUT` sengaja tidak diimplementasikan (`405 Method Not Allowed`). Skema validasi berada di [lib/schemas/v1-user-schema.ts](file:///c:/PEMWEB/tugas1/lib/schemas/v1-user-schema.ts), helper Problem Details di [lib/api/problem-details.ts](file:///c:/PEMWEB/tugas1/lib/api/problem-details.ts), dan spesifikasi OpenAPI 3.1.0 di [docs/api/openapi.yaml](file:///c:/PEMWEB/tugas1/docs/api/openapi.yaml).

---

## 2. Daftar 15 Skenario Uji `curl`

> **Prasyarat Pengujian Lokal:**  
> Karena `proxy.ts` mewajibkan cookie `veylora_session` untuk rute `/api/*` selain `/api/login` dan `/api/register`, pengujian `curl` dijalankan dengan menyertakan cookie sesi hasil login/registrasi (`-b "veylora_session=<TOKEN>"`).  
> Gunakan ID pengguna dummy yang dibuat pada skenario #5 (`<USER_ID>`, contoh hasil uji lokal: `cmwyra0a20002zwphdgvmxhlz`).

| No | Skenario & Perintah `curl` | Expected | Actual | Pass/Fail |
|---:|---|---|---|---|
| 1 | **GET koleksi normal (paginasi)**<br>`curl -i -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users?page=1&limit=5"` | `200 OK`, JSON `{ data, meta }` | `200 OK`, `application/json` | **PASS** |
| 2 | **GET koleksi dengan filter `search` & `notifications`**<br>`curl -i -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users?search=dummy&notifications=false"` | `200 OK`, data terfilter | *(Belum diuji terpisah)* | — |
| 3 | **GET koleksi dengan `limit` melebihi 50**<br>`curl -i -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users?limit=100"` | `422 Unprocessable Content`, `application/problem+json` | `422 Unprocessable Content`, `application/problem+json` | **PASS** |
| 4 | **POST dengan body JSON rusak (malformed)**<br>`curl -i -X POST -b "veylora_session=<TOKEN>" -H "Content-Type: application/json" -d "{bad json" "http://localhost:3000/api/v1/users"` | `400 Bad Request`, `application/problem+json` | `400 Bad Request`, `application/problem+json` | **PASS** |
| 5 | **POST buat pengguna dummy valid**<br>`curl -i -X POST -b "veylora_session=<TOKEN>" -H "Content-Type: application/json" -d "{\"username\":\"dummy_v1\",\"password\":\"Password123!\",\"displayName\":\"Dummy V1\",\"notifications\":false}" "http://localhost:3000/api/v1/users"` | `201 Created`, header `Location: /api/v1/users/<USER_ID>` | `201 Created`, `Location: /api/v1/users/cmwyra0a20002zwphdgvmxhlz` | **PASS** |
| 6 | **POST dengan body invalid (validasi Zod)**<br>`curl -i -X POST -b "veylora_session=<TOKEN>" -H "Content-Type: application/json" -d "{\"username\":\"a\",\"password\":\"12\"}" "http://localhost:3000/api/v1/users"` | `422 Unprocessable Content`, `application/problem+json` | `422 Unprocessable Content`, `application/problem+json` | **PASS** |
| 7 | **POST dengan `username` duplikat (`P2002`)**<br>`curl -i -X POST -b "veylora_session=<TOKEN>" -H "Content-Type: application/json" -d "{\"username\":\"dummy_v1\",\"password\":\"Password123!\"}" "http://localhost:3000/api/v1/users"` | `409 Conflict`, `application/problem+json` | `409 Conflict`, `application/problem+json` | **PASS** |
| 8 | **GET detail pengguna valid**<br>`curl -i -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users/<USER_ID>"` | `200 OK`, JSON `{ data }` tanpa `passwordHash` | `200 OK`, `application/json` | **PASS** |
| 9 | **GET detail dengan format ID tidak valid**<br>`curl -i -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users/invalid!id"` | `422 Unprocessable Content`, `application/problem+json` | `422 Unprocessable Content`, `application/problem+json` | **PASS** |
| 10 | **GET detail dengan ID tidak ditemukan**<br>`curl -i -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users/nonexistent123"` | `404 Not Found`, `application/problem+json` | `404 Not Found`, `application/problem+json` | **PASS** |
| 11 | **PATCH dengan body kosong `{}`**<br>`curl -i -X PATCH -b "veylora_session=<TOKEN>" -H "Content-Type: application/json" -d "{}" "http://localhost:3000/api/v1/users/<USER_ID>"` | `422 Unprocessable Content`, `application/problem+json` | `422 Unprocessable Content`, `application/problem+json` | **PASS** |
| 12 | **PATCH parsial valid (`displayName` & `notifications`)**<br>`curl -i -X PATCH -b "veylora_session=<TOKEN>" -H "Content-Type: application/json" -d "{\"displayName\":\"Updated Dummy\",\"notifications\":true}" "http://localhost:3000/api/v1/users/<USER_ID>"` | `200 OK`, data terbarui | `500 Internal Server Error` *(PostgreSQL `42501: permission denied for table User` pada role `veylora_app`)* | **FAIL** *(kendala izin DB lokal)* |
| 13 | **PATCH pada ID yang tidak ada (`P2025`)**<br>`curl -i -X PATCH -b "veylora_session=<TOKEN>" -H "Content-Type: application/json" -d "{\"displayName\":\"X\"}" "http://localhost:3000/api/v1/users/nonexistent123"` | `404 Not Found`, `application/problem+json` | `404 Not Found`, `application/problem+json` | **PASS** |
| 14 | **GET relasi `UserSettings` milik pengguna**<br>`curl -i -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users/<USER_ID>/settings"` | `200 OK`, JSON `{ data }` | `200 OK`, `application/json` | **PASS** |
| 15 | **DELETE pengguna valid (`204 No Content`) & cek `PUT` (`405`)**<br>`curl -i -X DELETE -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users/<USER_ID>"`<br>`curl -i -X PUT -b "veylora_session=<TOKEN>" "http://localhost:3000/api/v1/users/<USER_ID>"` | `DELETE`: `204 No Content` tanpa body; `PUT`: `405 Method Not Allowed` | `DELETE`: `500` *(PostgreSQL `42501: permission denied for table User`)*; `PUT`: `405 Method Not Allowed` | **FAIL** *(DELETE terkendala izin DB)* / **PASS** *(PUT 405)* |

---

## 3. Enam Kasus Uji Bruno / Thunder Client (dengan Assertion Status)

| No | Nama Request | Metode & URL | Body / Header | Assertion Status | Expected | Actual | Pass/Fail |
|---:|---|---|---|---|---|---|---|
| 1 | List Users Paginated | `GET http://localhost:3000/api/v1/users?page=1&limit=10` | Cookie `veylora_session=<TOKEN>` | `res.status === 200` | `200` | `200` | **PASS** |
| 2 | Create Dummy User | `POST http://localhost:3000/api/v1/users` | `Content-Type: application/json`, `{"username":"bruno_user","password":"Password123!","notifications":true}` | `res.status === 201` & `res.headers.location != null` | `201` | `201` *(diuji via payload dummy setara)* | **PASS** |
| 3 | Reject Malformed JSON | `POST http://localhost:3000/api/v1/users` | `Content-Type: application/json`, `{bad` | `res.status === 400` & `content-type` `application/problem+json` | `400` | `400` | **PASS** |
| 4 | Reject Invalid Body | `PATCH http://localhost:3000/api/v1/users/<USER_ID>` | `Content-Type: application/json`, `{}` | `res.status === 422` & `content-type` `application/problem+json` | `422` | `422` | **PASS** |
| 5 | Get User Settings Relation | `GET http://localhost:3000/api/v1/users/<USER_ID>/settings` | Cookie `veylora_session=<TOKEN>` | `res.status === 200` | `200` | `200` | **PASS** |
| 6 | Delete Non-Existent / Existing User | `DELETE http://localhost:3000/api/v1/users/<USER_ID>` | Cookie `veylora_session=<TOKEN>` | `res.status === 204` | `204` | `500` *(role DB `veylora_app` belum memiliki izin `DELETE`)* | **FAIL** *(kendala izin DB lokal)* |

---

## 4. Hasil Pemeriksaan Statis & Validasi OpenAPI

* `npx tsc --noEmit`: **0 errors** (Exit Code `0`)
* `npm run lint`: **0 errors, 0 warnings** (Exit Code `0`)
* `npx @redocly/cli lint docs/api/openapi.yaml`: **Valid — 0 errors, 0 warnings** (Exit Code `0`)
* `npx @redocly/cli build-docs docs/api/openapi.yaml -o docs/api/index.html`: **Berhasil (`298 KiB`)** (Exit Code `0`)
