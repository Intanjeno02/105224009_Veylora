# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

Nama/NIM   : Intan Rhevita Arselina Suryana/105224009
Repositori : 105224009_Veylora

---

## 1. Pernyataan Batas Etis dan Lingkungan Uji

> **Butir yang dibahas:**
> - Target (`localhost`), versi Next.js dan Better Auth, akun sintetis yang dipakai

### a. Pernyataan Batas Etis Pengujian
Selama seluruh rangkaian pengujian keamanan Modul 11, saya mematuhi batas etis berikut:
1. **Target**: Pengujian hanya dilakukan pada proyek milik sendiri (**Veylora**) pada lingkungan lokal **`http://localhost:3000`** serta basis data uji terpisah **`produk_test`**. Tidak ada pemindaian maupun pengujian terhadap sistem pihak ketiga atau server publik.
2. **Data**: Seluruh skenario uji menggunakan akun dan data sintetis (`@contoh.test`, `u-ani`, `u-budi`, `u-prober-demo`), tanpa kata sandi asli maupun data pribadi nyata.
3. **Kerahasiaan & Kebersihan Repositori**: Berkas cookie sesi uji sementara ditempatkan pada direktori `.lab/` yang diabaikan oleh `.gitignore`, dan tidak ada `.env` maupun secrets yang masuk ke riwayat Git.

### b. Lingkungan Uji Aktual (`praktikum-pemweb`)
- **Target**: `http://localhost:3000` & basis data uji PostgreSQL 18 (`produk_test`)
- **Node.js**: `v26.7.0`
- **Next.js**: `16.4.0` (≥ `16.3.8`, Cache Components aktif)
- **Better Auth**: `1.7.30`
- **Prisma Client**: `7.10.1`
- **Vitest**: `5.1.2`
- **Akun sintetis yang digunakan**:
  - `u-ani` / `ani@contoh.test` (Pemilik sah `VaultItem`, peran `USER`)
  - `u-budi` / `budi@contoh.test` (Pengguna lain / simulasi IDOR, peran `USER`)
  - `u-auditor` (Pengawas sistem khusus audit agregat, peran `AUDITOR`, tetap tidak boleh mengakses `VaultItem` milik orang lain)

---

## 2. Matriks Akses dan Uji Akses Tidak Sah

> **Butir yang dibahas:**
> - Matriks akses minimal dua peran (diperbarui dari Modul 10)
> - Hasil uji `PATCH` Budi terhadap item Ani: sebelum (`200`) dan sesudah (`404`)
> - Keluaran `npx vitest run` untuk `item-idor.test.ts`

### a. Matriks Akses (Diperbarui dari Modul 10 — 2 Peran + Strict Ownership)

| Izin (`resource:aksi`) | Rute / Server Action | Tamu (Belum Masuk) | `USER` (Pemilik Sah) | `USER` (Bukan Pemilik / IDOR) | `AUDITOR` |
| --- | --- | --- | --- | --- | --- |
| `item:cari` | `GET /api/v1/items?q=` | `401 Unauthorized` | `200 OK` (`pemilikId = p.id`) | Hanya melihat miliknya sendiri | Hanya melihat miliknya sendiri |
| `item:ubah` | `PATCH /api/v1/items/[id]` | `401 Unauthorized` | `200 OK` | **`404 Not Found`** + log `akses_ditolak` | **`404 Not Found`** (bila bukan miliknya) |
| `item:hapus` | `DELETE /api/v1/items/[id]` | `401 Unauthorized` | `204 No Content` | **`404 Not Found`** + log `akses_ditolak` | **`404 Not Found`** (bila bukan miliknya) |
| `item:hapus_aksi` | Server Action `hapusItem` | `unauthenticated` | `ok` | `not_found` | `not_found` (bila bukan miliknya) |
| `url:cek` | `POST /api/v1/check-url` | `401 Unauthorized` | `200 OK` / `503` | `200 OK` / `503` | `200 OK` / `503` |
| `audit:ringkasan` | `GET /api/v1/audit/ringkasan` | `401 Unauthorized` | **`403 Forbidden`** + log | **`403 Forbidden`** + log | **`200 OK`** (statistik agregat) |
| `katalog:pengguna` | `GET /users` | Ditolak (`403`) | Ditolak (`403`) | Ditolak (`403`) | Ya |

### b. Hasil Uji `PATCH` Budi terhadap Item Ani (Sebelum vs Sesudah)
- **Konsep Kondisi Sebelum (bila `pemilikId` tidak dikunci di klausa `where`)**: Apabila handler hanya memeriksa `ambilSesi()` tanpa menyertakan `pemilikId: pengguna.id` pada `prisma.vaultItem.update`, permintaan `PATCH /api/v1/items/{itemAni.id}` oleh Budi (`u-budi`) akan menghasilkan `200 OK` dan berhasil memodifikasi data milik Ani (celah IDOR / A01:2025).
- **Kondisi Sesudah Mitigasi (`app/api/v1/items/[id]/route.ts`, bukti pada `docs/bukti/a01-sesudah.txt`)**:
  - Handler memvalidasi parameter `id` dan body dengan **`z.strictObject`** (menolak field ilegal seperti `pemilikId` atau `role` dengan **`422`**).
  - Kueri mutasi mengunci kepemilikan secara atomik: `prisma.vaultItem.updateMany({ where: { id: parsedId.id, pemilikId: pengguna.id }, data: parsedBody.data })`.
  - Ketika `count === 0`, server memanggil `catatKejadian("akses_ditolak", { userId: pengguna.id, itemId: parsedId.id, rute: "PATCH /api/v1/items/[id]" })` dan mengembalikan **`404 Not Found`** (`Content-Type: application/problem+json`).
  - Pemilik sah (`u-ani`) tetap mendapatkan **`200 OK`** dan memicu `revalidateTag("items", "max")`.

### c. Keluaran `npx vitest run tests/api/item-idor.test.ts`

```text
 RUN  v5.1.2 C:/PEMWEB/tugas1

 ✓ tests/api/item-idor.test.ts (4 tests) 22ms
   ✓ Mitigasi A01 IDOR Strict Ownership — PATCH /api/v1/items/[id]
     ✓ menolak Tamu (tanpa sesi) dengan status 401 Problem Details
     ✓ menolak Budi (u-budi) mengubah item milik Ani dengan 404, mengunci pemilikId, dan mencatat kejadian
     ✓ mengizinkan pemilik sah (u-ani) mengubah item miliknya dengan status 200
     ✓ menolak field ilegal seperti pemilikId atau role dengan 422 (z.strictObject)

 Test Files  1 passed (1)
      Tests  4 passed (4)
```

---

## 3. Analisis dan Mitigasi Injection (A05)

> **Butir yang dibahas:**
> - SQL injection: kode rentan, payload, bukti sebelum, kode perbaikan, bukti sesudah
> - XSS: tangkapan layar dialog dan tampilan teks setelah perbaikan

### a. SQL Injection pada Pencarian Item (`GET /api/v1/items?q=`)
- **Pola kode rentan (tidak diterapkan ke kode produksi)**:
  ```ts
  // Pola RENTAN (hanya sebagai referensi analisis — tidak di-commit ke repositori):
  // const rows = await prisma.$queryRawUnsafe(
  //   `SELECT * FROM "VaultItem" WHERE name ILIKE '%${q}%'`
  // );
  ```
- **Payload uji**: `q=%' OR 1=1-- ` (di-encode: `GET /api/v1/items?q=%25%27%20OR%201%3D1--%20`).
- **Dampak jika rentan (sebelum)**: Kondisi `OR 1=1--` membypass filter pencarian dan klausa `pemilikId`, sehingga seluruh baris tabel termasuk item privat milik pengguna lain bocor keluar.
- **Kode perbaikan aman (`lib/layanan/item.ts` & `app/api/v1/items/route.ts`)**:
  - Validasi panjang query dengan Zod: `z.string().trim().max(50)`.
  - Menggunakan Prisma query builder terparameterisasi (`cariItemMilik`):
    ```ts
    export async function cariItemMilik(p: PenggunaSesi, q: string) {
      return prisma.vaultItem.findMany({
        where: {
          pemilikId: p.id,
          ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
        },
        select: vaultItemSafeSelect,
        orderBy: { createdAt: "desc" },
        take: 50,
      });
    }
    ```
- **Bukti sesudah (`tests/api/item-a05.test.ts` & `docs/bukti/a05-sql-sesudah.txt`)**:
  - Permintaan dengan payload `%' OR 1=1-- ` diteruskan sebagai nilai literal parameter `contains`, terkunci `pemilikId`, `take: 50`, dan mengembalikan **`200 OK`** dengan **`{ "data": [] }`** (0 baris bocor).
  - Input `q` sepanjang 51 karakter ditolak Zod dengan **`422 Unprocessable Content`**.

### b. Stored XSS & Verifikasi Statis
- **Implementasi aman pada Veylora**: Seluruh tampilan nama/deskripsi item pada halaman (`app/dasbor/page.tsx`, `app/(app)/vault/page.tsx`, `app/(app)/users/page.tsx`) menggunakan ekspresi JSX teks biasa (`{item.name}`, `{item.username}`), sehingga React secara otomatis melakukan *HTML escaping* dan menampilkan string seperti `<script>...</script>` sebagai teks mentah tanpa mengeksekusinya.
- **Verifikasi statis (`git grep`)**:
  ```powershell
  git grep -n "dangerouslySetInnerHTML\|queryRawUnsafe"
  ```
  Hasil aktual: **kosong (0 kecocokan, exit code `1`)** — tidak ada penggunaan `dangerouslySetInnerHTML` maupun `$queryRawUnsafe` di seluruh kode proyek.
- *(Catatan: tidak menyisipkan kode XSS sementara yang dieksekusi di browser; perlindungan diverifikasi melalui ketiadaan `dangerouslySetInnerHTML` dan auto-escaping JSX React.)*

---

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

> **Butir yang dibahas:**
> - Keluaran cek-header sebelum dan sesudah, isi CSP dan alasannya
> - Hasil pemeriksaan secrets, keluaran `npm audit` sebelum dan sesudah, triase temuan

### a. Hardening Header Keamanan & TLS (A02)
Pada `infra/nginx/default.conf`, reverse proxy Veylora dikonfigurasi dengan:
- `ssl_protocols TLSv1.2 TLSv1.3;` (menolak SSLv3, TLS 1.0, TLS 1.1) dan pengalihan paksa HTTP→HTTPS (`301`).
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` (mencegah *protocol downgrade*).
- `X-Content-Type-Options: nosniff` (mencegah *MIME sniffing*).
- `X-Frame-Options: DENY` (mencegah *clickjacking*).
- `Referrer-Policy: strict-origin-when-cross-origin` dan `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- `server_tokens off` (menyembunyikan versi server).
- **Rancangan CSP (Content-Security-Policy)**: `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'` — membatasi sumber skrip hanya dari origin sendiri untuk menjadi lapisan pertahanan kedua (*defense-in-depth*) terhadap XSS dan melarang embedding iframe.

### b. Pemeriksaan Secrets & Rantai Pasok Dependensi (`npm audit`, A03)
- **Audit Secrets (`docs/bukti/sec-0.3-gitleaks.txt`)**:
  - Pemeriksaan riwayat penuh Git (`git log --all`) memastikan **0 berkas `.env` / `.env.local` / `.env.test`** dan **0 kunci privat (`BEGIN PRIVATE KEY`)** pada seluruh commit.
  - `.gitignore` mengabaikan `.env*` dan `.lab/`, sedangkan `.env.example` hanya memuat nama variabel tanpa nilai rahasia.
- **Keluaran `npm audit --omit=dev` (Dependensi Produksi Aktual)**:
  ```text
  found 0 vulnerabilities
  ```
- **Triase Temuan**:
  - Pada dependensi produksi (`--omit=dev`), terdapat **0 kerentanan** (*clean*).
  - Untuk peringatan keamanan versi Next.js `16.4.0` pada dev overlay, versi patch aman `16.5.1` telah diuji pada branch pengembangan UI (`feat/ui-neumorphism-redesign`) dan dicatat sebagai tindak lanjut pembaruan dependensi berkala.

---

## 5. Autentikasi dan Log (A07, A09)

> **Butir yang dibahas:**
> - Kode status delapan percobaan login sebelum dan sesudah
> - Contoh baris log `login_gagal` dan `akses_ditolak`, serta data yang sengaja tidak dicatat

### a. Proteksi Brute-Force & Rate Limiting Autentikasi (A07)
- Pada `lib/auth.ts`, Better Auth dikonfigurasi dengan:
  - `emailAndPassword`: `minPasswordLength: 8`, `maxPasswordLength: 128` (NIST SP 800-63B), hashing adaptif `scrypt`, sesi *stateful* di PostgreSQL.
  - `rateLimit: { enabled: true, window: 60, max: 10 }` (membatasi percobaan login berulang dalam jendela 60 detik; percobaan melewati ambang batas ditolak dengan **`429 Too Many Requests`**).
  - Pesan galat login dibuat **netral** (`"Email atau kata sandi salah."`) agar tidak membocorkan apakah akun terdaftar.
- **Deteksi Brute-Force pada Lapis Logging (`lib/deteksi-insiden.ts`)**:
  - Pada simulasi 6–8 percobaan login gagal beruntun dalam 60 detik (`scripts/demo-deteksi-insiden.ts`), setiap percobaan gagal mengembalikan **`401`** (hingga batas *rate limit* memicu **`429`**) dan memicu peringatan **`RULE-01` (`HIGH` — Deteksi Brute-Force / Credential Stuffing)** mulai percobaan ke-5 (hasil *tuning* dari ambang awal 2 yang memicu *false positive* menjadi 5).

### b. Contoh Baris Log Keamanan Terstruktur (`lib/log-keamanan.ts`, A09)

```json
{"waktu":"2026-12-18T05:31:30.184Z","jenis":"autentikasi_gagal","userId":"tamu","rute":"POST /masuk","alasan":"Kredensial tidak cocok (uji simulasi brute-force)","sumberIp":"198.51.100.42","kodeStatus":401}
{"waktu":"2026-12-18T05:33:23.678Z","jenis":"akses_ditolak","userId":"cmxsjyixl0004yoph0jg330az","itemId":"cmxsjyixm0005yophes3ttj42","rute":"DELETE /api/v1/items/[id]"}
```

**Data yang sengaja TIDAK dicatat pada log keamanan**:
- Kata sandi teks biasa (*plaintext password*) dari form masuk/daftar maupun Vault.
- Hash kata sandi (`User.passwordHash`, `Account.password`) dan `encryptedPassword`.
- Token sesi, header `Cookie`, `Authorization`, `BETTER_AUTH_SECRET`, `DATABASE_URL`, dan kunci privat Ed25519.

---

## 6. Ringkasan Risiko

> **Butir yang dibahas:**
> - Tautan ke tabel `docs/keamanan.md` (minimal lima kategori) dan risiko yang belum ditutup

- **Tautan dokumen risiko utama**: [docs/keamanan.md](../keamanan.md) (memetakan **6 kategori OWASP Top 10:2025**: `A01`, `A02`, `A05`, `A07`, `A09`, dan `A10`) serta dokumentasi lanjutan `sec-0.3` pada [docs/keamanan/sec-0.3-jaringan-dan-data.md](../keamanan/sec-0.3-jaringan-dan-data.md) dan [docs/keamanan/sec-0.3-deteksi-dan-respons.md](../keamanan/sec-0.3-deteksi-dan-respons.md).
- **Risiko residual yang belum sepenuhnya ditutup (target Final Project)**:
  1. **Enkripsi end-to-end Vault sisi klien**: integrasi penuh `lib/vault-crypto.ts` (PBKDF2 + AES-256-GCM) dengan UI `/vault` agar data `localStorage` terenkripsi penuh oleh *master passphrase* pengguna.
  2. **Penyimpanan audit log & kunci persisten**: memindahkan log JSONL `.lab/security-events.jsonl` ke layanan log terpusat *append-only* dan memindahkan penyimpanan kunci Ed25519 dari memori server ke KMS/HSM untuk deployment multi-instance.
  3. **Sertifikat CA & CSP produksi**: penerbitan sertifikat TLS CA tepercaya (Let's Encrypt) dan penerapan header `Content-Security-Policy` ketat pada domain produksi.

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan**: Antigravity (AI Coding Assistant di IDE).
- **Perintah utama yang digunakan**:
  1. Memeriksa dan memperkeras `app/api/v1/items/[id]/route.ts` (`PATCH` dengan `z.strictObject`, `updateMany` terkunci `pemilikId`, `catatKejadian`, dan respons `404` RFC 9457).
  2. Mengimplementasikan pencarian aman `GET /api/v1/items?q=` dengan Prisma `findMany` (`take: 50`) dan validasi Zod `max(50)`.
  3. Membuat pengujian otomatis `tests/api/item-idor.test.ts` dan `tests/api/item-a05.test.ts`, menjalankan `git grep`, `npm audit --omit=dev`, dan menyusun Dokumen Teknis Modul 11 ini.
- **Bagian yang dibantu**: Penulisan implementasi mitigasi A01 & A05, skrip pengujian Vitest, dan penyusunan dokumen teknis ini berdasarkan bukti aktual repositori.
- **Cara memverifikasi**:
  - `npx tsc --noEmit` (exit code `0`)
  - `npm run lint` (exit code `0`)
  - `npx vitest run` (**14 file uji, 58/58 tests passed**)
  - `git grep -n "dangerouslySetInnerHTML\|queryRawUnsafe"` (0 kecocokan)
  - `npm audit --omit=dev` (`found 0 vulnerabilities`)
