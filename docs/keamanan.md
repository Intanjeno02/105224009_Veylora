# Dokumentasi Keamanan Veylora (Milestone 3 — v0.3)

**Nama/NIM:** Intan Rhevita Arselina Suryana / 105224009  
**Repositori:** `105224009_Veylora`  
**Stack:** Next.js 16 (App Router), Better Auth `1.7.30`, Prisma 7, PostgreSQL, Zod v4, Vitest 5

---

## 1. Mekanisme Autentikasi dan Manajemen Sesi

- **Pustaka & Adapter**: Menggunakan **`better-auth` `1.7.30`** (`lib/auth.ts`, `app/api/auth/[...all]/route.ts`) dengan `prismaAdapter(prisma, { provider: "postgresql" })`.
- **Strategi Sesi**: Sesi *stateful* tersimpan pada tabel `Session` di PostgreSQL (`expiresIn: 7 hari`, `updateAge: 24 jam`), sehingga sesi dapat langsung dicabut di server ketika pengguna keluar (`signOut`).
- **Cookie & Plugin**: Menggunakan `nextCookies()` (elemen terakhir `plugins`) dengan atribut `HttpOnly`, `SameSite=Lax`, `Path=/`, serta `Secure` pada HTTPS/produksi.
- **Standar Kata Sandi (NIST SP 800-63B)**:
  - Hashing adaptif `scrypt` (Better Auth) dan `bcryptjs` (`User.passwordHash`).
  - Panjang kata sandi **8–128 karakter** tanpa pemotongan dan tanpa `.trim()` pada kata sandi agar frasa sandi ber-spasi tetap utuh.
  - Pesan galat autentikasi bersifat netral untuk mencegah *account enumeration*.
  - Pembatasan laju percobaan (*rate limiting*) aktif (`window: 60s`, `max: 10`).
- **Keamanan Role (`input: false`)**: Field `User.role` (`enum Role { USER, AUDITOR }`, default `USER`) dikelola sepenuhnya di sisi server dan tidak dapat diisi dari input pendaftaran maupun payload API (*Mass Assignment prevention*).

---

## 2. Matriks Hak Akses (RBAC 2 Peran + Strict Ownership)

Veylora menerapkan **2 peran** (`USER` dan `AUDITOR`) yang dipadukan dengan **kepemilikan ketat (strict ownership)** pada data brankas pribadi: bahkan peran `AUDITOR` **tidak boleh** membaca, mengubah, atau menghapus `VaultItem` milik pengguna lain.

| Izin (`resource:aksi`) | Rute / Server Action | Tamu (Belum Masuk) | `USER` (Pemilik Sah) | `USER` (Bukan Pemilik / IDOR) | `AUDITOR` |
| --- | --- | --- | --- | --- | --- |
| `auth:daftar` | Server Action `daftar` (`/daftar`) | Ya (role dipaksa `USER`) | Ya | Ya | Ya |
| `auth:masuk` | Server Action `masuk` (`/masuk`) | Ya | Ya | Ya | Ya |
| `auth:keluar` | Server Action `keluar` | Redirect `/masuk` | Ya | Ya | Ya |
| `dasbor:baca` | `GET /dasbor` (`sesiWajib`) | Redirect `/masuk` | Ya (milik sendiri) | Ya (hanya milik sendiri) | Ya (hanya milik sendiri) |
| `item:cari` | `GET /api/v1/items?q=` | `401 Unauthorized` | `200 OK` (`pemilikId = p.id`) | Hanya melihat miliknya | Hanya melihat miliknya |
| `item:ubah` | `PATCH /api/v1/items/[id]` | `401 Unauthorized` | `200 OK` | `404 Not Found` + log | `404 Not Found` (bila bukan miliknya) |
| `item:hapus` | `DELETE /api/v1/items/[id]` | `401 Unauthorized` | `204 No Content` | `404 Not Found` + log | `404 Not Found` (bila bukan miliknya) |
| `item:hapus_aksi` | Server Action `hapusItem` | `unauthenticated` | `ok` | `not_found` | `not_found` (bila bukan miliknya) |
| `url:cek_eksternal` | `POST /api/v1/check-url` | `401 Unauthorized` | `200 OK` / `503` | `200 OK` / `503` | `200 OK` / `503` |
| `audit:ringkasan` | `GET /api/v1/audit/ringkasan` | `401 Unauthorized` | **`403 Forbidden`** + log | **`403 Forbidden`** + log | **`200 OK`** (statistik agregat) |
| `katalog:pengguna` | `GET /users` (`app/(app)/users/page.tsx`) | Ditolak (`403`) | Ditolak (`403`) | Ditolak (`403`) | Ya |
| `cuaca:baca` | `GET /api/v1/cuaca` | `200 OK` / `503` | `200 OK` / `503` | `200 OK` / `503` | `200 OK` / `503` |

### Penegakan di Sisi Server
- **`proxy.ts`**: Pengalihan optimistik berbasis keberadaan cookie sesi (`getSessionCookie(request)`), **bukan** pengaman tunggal (mitigasi CVE-2025-29927).
- **`lib/dal.ts` (`server-only`)**: Verifikasi kriptografis sesi terhadap PostgreSQL (`ambilSesi()`, `sesiWajib()`, `memilikiPeran()`).
- **`lib/layanan/item.ts` (`server-only`)**: Seluruh operasi Prisma mengunci `where: { pemilikId: p.id }` secara atomik (`updateMany`, `deleteMany`, `findMany`).

---

## 3. Pemetaan Risiko OWASP Top 10:2025 dan Kontrol Mitigasi

| No | Kategori OWASP Top 10:2025 | Ancaman pada Veylora | Kontrol Mitigasi yang Diterapkan | Alasan Pemilihan |
| --- | --- | --- | --- | --- |
| 1 | **A01:2025 — Broken Access Control** | IDOR pada `VaultItem` lintas pengguna, akses endpoint audit oleh `USER`, serta bypass `proxy.ts` (CVE-2025-29927) dan injeksi `role`. | Pemeriksaan sesi & peran di server (`lib/dal.ts`), kunci atomik `where: { id, pemilikId: p.id }` dengan respons `404`, `memilikiPeran(["AUDITOR"])` dengan `403`, serta `role` berstatus `input: false` & `z.strictObject`. | Mencegah pencurian/perusakan data antar-pengguna, mencegah eskalasi peran, dan menghindari *resource enumeration*. |
| 2 | **A02:2025 — Security Misconfiguration** | Kebocoran detail internal/stack trace saat galat, cookie tanpa flag aman, dan rahasia `.env` masuk Git. | Format galat terstandar **RFC 9457 (`application/problem+json`)** tanpa stack trace ke klien (`lib/api/problem-details.ts`), cookie `HttpOnly` + `SameSite=Lax`, `.env*` & `.lab/` di `.gitignore`, dan `.env.example` tanpa nilai rahasia. | Mengurangi permukaan informasi yang bisa dimanfaatkan penyerang saat fase pengintaian. |
| 3 | **A05:2025 — Injection** | SQL Injection pada pencarian `GET /api/v1/items?q=...` dan Stored XSS pada tampilan item. | Seluruh kueri memakai Prisma query builder terparameterisasi (`contains`, `take: 50`), validasi panjang Zod (`max(50)`), tanpa `$queryRawUnsafe`, dan rendering JSX aman tanpa `dangerouslySetInnerHTML` (diverifikasi dengan `git grep`). | Menjamin masukan pengguna selalu diperlakukan sebagai data, bukan kode SQL maupun HTML/JS. |
| 4 | **A07:2025 — Authentication Failures** | Serangan *brute-force*, *account enumeration*, sesi tak bisa dicabut, dan kata sandi lemah. | Better Auth sesi *stateful* di PostgreSQL, hashing `scrypt`, batas panjang 8–128 karakter (NIST SP 800-63B), pesan galat netral, dan `rateLimit` (10 req / 60s). | Memastikan autentikasi tahan terhadap tebakan sandi daring dan kebocoran sesi dapat segera dicabut. |
| 5 | **A09:2025 — Security Logging and Alerting Failures** | Upaya akses tidak sah tidak tercatat, atau log membocorkan kata sandi/token. | Logger terstruktur `lib/log-keamanan.ts` (`catatKejadian`) mencatat `waktu`, `jenis` (`akses_ditolak`, `autentikasi_gagal`), `userId`, `itemId`, dan `rute` tanpa menyertakan kata sandi, hash, token, atau cookie. | Mendukung audit lintas matkul (Keamanan Siber `sec-0.3`) secara aman tanpa kebocoran kredensial. |
| 6 | **A10:2025 — Mishandling of Exceptional Conditions & SSRF** | Layanan eksternal lambat/gagal menyebabkan crash, atau `POST /api/v1/check-url` dimanfaatkan memindai jaringan internal (`127.0.0.1`, `169.254.169.254`). | `AbortSignal.timeout(3000)`, validasi respons eksternal dengan Zod, *graceful fallback* `503 Problem Details` + fallback UI lokal, serta `adalahHostPrivat()` yang menolak loopback/IP privat dengan `422`. | Menjaga ketersediaan aplikasi saat dependensi eksternal gagal dan mencegah serangan SSRF. |

---

## 4. Laporan dan Bukti Pengujian Keamanan (Vitest)

Seluruh pengujian dijalankan pada basis data uji terpisah (`produk_test`) menggunakan data sintetis (`@contoh.test`) dan tiruan layanan eksternal (`vi.stubGlobal("fetch", ...)`).

| No | Kategori Uji | Skenario Pengujian | Berkas Uji | Hasil Diharapkan | Hasil Aktual | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Tanpa Sesi (`401`) | Tamu memanggil `GET /api/v1/audit/ringkasan` | `tests/api/audit-rbac.test.ts` | `401` (`application/problem+json`) + log `autentikasi_gagal` | `401` + log tercatat | **PASS** |
| 2 | Peran Tidak Berizin (`403`) | Peran `USER` memanggil `GET /api/v1/audit/ringkasan` | `tests/api/audit-rbac.test.ts` | `403 Forbidden` (`application/problem+json`) + log `akses_ditolak` | `403 Forbidden` + log tercatat | **PASS** |
| 3 | Peran Berizin (`200`) | Peran `AUDITOR` memanggil `GET /api/v1/audit/ringkasan` | `tests/api/audit-rbac.test.ts` | `200 OK`, `Cache-Control: no-store`, statistik agregat | `200 OK`, data agregat aman | **PASS** |
| 4 | IDOR `PATCH` (`404`) | Budi (`u-budi`) mengubah item milik Ani (`id: "1"`) | `tests/api/item-idor.test.ts` | `404` + `updateMany` terkunci `pemilikId: "u-budi"` + log | `404` + `where` terkunci + log | **PASS** |
| 5 | Mass Assignment (`422`) | Body `PATCH` menyisipkan `pemilikId` & `role: "ADMIN"` | `tests/api/item-idor.test.ts` | `422` ditolak `z.strictObject` | `422`, `updateMany` tidak dipanggil | **PASS** |
| 6 | IDOR `DELETE` (`404`) | Pengguna B menghapus `itemA` milik Pengguna A | `tests/api/aksesitem.test.ts` | `404`, baris DB tetap `1` | `404`, baris DB tetap `1` | **PASS** |
| 7 | Server Action IDOR | Pengguna B memanggil `hapusItem(itemA.id)` | `tests/aksi/hapus-item.test.ts` | `{ status: "not_found" }`, baris DB tetap `1` | `not_found`, baris DB tetap `1` | **PASS** |
| 8 | SQLi Prevention (A05) | `GET /api/v1/items?q=%' OR 1=1-- ` | `tests/api/item-a05.test.ts` | `200` dengan `[]`, parameter aman `contains` + `take: 50` | `200` dengan `[]` | **PASS** |
| 9 | SSRF & Fallback (A10) | `POST /api/v1/check-url` ke `http://127.0.0.1` & layanan `503` | `tests/api/check-url.test.ts` | `422` untuk IP privat; `503` Problem Details saat DoH gagal | `422` & `503` sesuai kontrak | **PASS** |

- **Verifikasi statis**: `git grep -n "dangerouslySetInnerHTML\|queryRawUnsafe"` → **0 temuan**.
- **Suite Vitest penuh**: **11 file uji, 46/46 tests passed**.

---

## 5. Keterbatasan Implementasi dan Risiko Residual (Untuk Final Project)

1. **Enkripsi Kredensial End-to-End (Client-Side Vault)**: Data akun pada halaman `/vault` saat ini masih disimpan pada `localStorage` perangkat pengguna tanpa enkripsi kunci turunan (*master passphrase* + Web Crypto AES-GCM / Argon2). Risiko residual: bila perangkat fisik/browser terkompromi XSS pihak ketiga, data `localStorage` dapat dibaca. Solusi lanjutan akan diintegrasikan bersama mata kuliah **Kriptografi**.
2. **Audit Log Persisten**: `catatKejadian()` saat ini menulis log terstruktur ke *stdout/stderr* server. Pada Final Project perlu diteruskan ke tabel audit terpisah atau layanan SIEM/log terpusat dengan retensi dan proteksi integritas (*append-only*).
3. **Intelijen Ancaman URL Lanjutan**: Verifikasi domain melalui Cloudflare DoH memastikan status resolusi DNS & DNSSEC secara *real-time*, namun belum menggantikan basis data reputasi phishing penuh (seperti Safe Browsing / URLhaus ber-API key).
## 6. Dokumentasi Lanjutan Keamanan Jaringan, Data & Respons Insiden (`sec-0.3`)

- **Bagian A — Keamanan Jaringan & Data**: [docs/keamanan/sec-0.3-jaringan-dan-data.md](keamanan/sec-0.3-jaringan-dan-data.md) (firewall, segmentasi Docker, TLS 1.2/1.3, audit `gitleaks`/`nmap`, klasifikasi data, uji backup-restore nyata, dan analisis risiko sebelum–sesudah).
- **Bagian B — Deteksi dan Respons Insiden**: [docs/keamanan/sec-0.3-deteksi-dan-respons.md](keamanan/sec-0.3-deteksi-dan-respons.md) (logging terpusat UTC, 3 aturan deteksi + skrip demo ulang, analisis TP/FP & tuning, Playbook IR, serta simulasi insiden & evaluasi RTO/RPO).

