# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

Nama/NIM   : Intan Rhevita Arselina Suryana/105224009
Repositori : 105224009_Veylora
Pustaka    : better-auth 1.7.30

---

## 1. Rancangan Autentikasi

> **Butir yang dibahas:**
> - Metode masuk, strategi sesi, masa berlaku, dan atribut cookie sesi
> - Algoritma hash kata sandi dan batas panjang kata sandi
> - Cara akun ADMIN dibuat dan alasan `role` tidak dapat diisi dari input

### a. Metode Masuk, Strategi Sesi, Masa Berlaku, dan Atribut Cookie Sesi
- **Metode masuk**: Autentikasi berbasis kredensial (`emailAndPassword` pada Better Auth `1.7.30` di `lib/auth.ts`, dengan adaptasi input `username` + `password` di `app/(auth)/actions.ts`) yang diproses melalui Server Action (`daftar`, `masuk`, `keluar`) dan Route Handler `app/api/auth/[...all]/route.ts`.
- **Strategi sesi**: **Stateful database session** menggunakan `prismaAdapter(prisma, { provider: "postgresql" })`. Setiap sesi tersimpan pada tabel `Session` di PostgreSQL (`token` unik, `userId`, `expiresAt`, `ipAddress`, `userAgent`), sehingga sesi dapat langsung dicabut di server saat pengguna keluar (*sign out*).
- **Masa berlaku sesi**: `expiresIn: 60 * 60 * 24 * 7` (7 hari) dengan perpanjangan otomatis `updateAge: 60 * 60 * 24` (setiap 24 jam aktif).
- **Proteksi brute-force**: `rateLimit` bawaan Better Auth diaktifkan (`window: 60` detik, `max: 10` percobaan).
- **Atribut cookie sesi**: Dikelola otomatis oleh Better Auth bersama plugin `nextCookies()` (ditempatkan sebagai elemen terakhir array `plugins` pada `lib/auth.ts`) dengan atribut `HttpOnly` (tidak dapat dibaca JavaScript/XSS), `SameSite=Lax` (mitigasi CSRF), `Path=/`, dan `Secure` pada lingkungan HTTPS/produksi.

### b. Algoritma Hash Kata Sandi dan Batas Panjang Kata Sandi
- **Algoritma hash**:
  - **Better Auth (`Account.password`)**: menggunakan **`scrypt`** (KDF tahan serangan brute-force berbasis memori) secara bawaan dengan *salt* unik per akun.
  - **Kompatibilitas tabel `User.passwordHash`**: menggunakan **`bcryptjs`** (*salted adaptive hashing*).
- **Batas panjang kata sandi (standar NIST SP 800-63B)**:
  - **Minimal 8 karakter** dan **maksimal 128 karakter** (`minPasswordLength: 8`, `maxPasswordLength: 128` pada `lib/auth.ts` dan skema Zod `app/(auth)/actions.ts`).
  - Kata sandi **tidak di-`trim()`** dan tidak dipotong agar frasa sandi (*passphrase*) yang mengandung spasi tetap utuh.
  - Pesan galat saat masuk dibuat **netral** (`"Username atau kata sandi salah."` / `"Email atau kata sandi salah."`) baik saat validasi gagal maupun saat kredensial tidak cocok, guna mencegah *account enumeration*.

### c. Kebijakan Tanpa Peran ADMIN dan Alasan `role` Tidak Dapat Diisi dari Input
- **Rancangan tanpa peran ADMIN**: Sesuai kebutuhan privasi produk **Veylora** (asisten keamanan digital pribadi), aplikasi ini **secara sengaja tidak memiliki peran `ADMIN`** (`additionalFields.role` tidak ditambahkan pada `lib/auth.ts`). Tujuannya agar tidak ada pengelola maupun pengguna lain yang dapat membaca, mengubah, atau menghapus data pribadi milik pengguna lain.
- **Alasan `role` tidak dapat diisi dari input**:
  - Skema validasi Zod (`daftarSchema` di `app/(auth)/actions.ts`) hanya menerima field yang diizinkan secara eksplisit (`name`, `username`/`email`, `password`).
  - Field tak dikenal seperti `role: "ADMIN"` otomatis dibuang (*stripped*) oleh Zod dan tidak didefinisikan pada konfigurasi Better Auth maupun model Prisma `User`, sehingga percobaan eskalasi hak akses (*Mass Assignment* / OWASP A01:2025) mustahil dilakukan melalui formulir pendaftaran maupun payload API.

---

## 2. Matriks Akses

> **Butir yang dibahas:**
> - Tabel izin `resource:aksi` × tamu dan minimal dua peran
> - Aturan kepemilikan objek dan kode status setiap penolakan

Pada Veylora, karena tidak terdapat peran `ADMIN` yang boleh mengakses data milik pengguna lain, pemisahan akses diterapkan berdasarkan **status autentikasi** dan **kepemilikan objek** (Tamu, Pengguna Pemilik Sah, dan Pengguna Lain / skenario IDOR):

| Izin (`resource:aksi`) | Tamu (Belum Masuk) | Pengguna (Pemilik Sah) | Pengguna Lain (Bukan Pemilik / IDOR) |
| --- | --- | --- | --- |
| `auth:daftar` (`POST /daftar`) | Ya | Ya | Ya |
| `auth:masuk` (`POST /masuk`) | Ya | Ya | Ya |
| `auth:keluar` (`POST keluar`) | Redirect `/masuk` | Ya | Ya |
| `dasbor:baca` (`GET /dasbor`) | Redirect `/masuk` | Ya (hanya item milik sendiri) | Ya (hanya item milik sendiri) |
| `item:baca_daftar` (`daftarItemMilik`) | `401` / Redirect `/masuk` | Ya (`where: { pemilikId: p.id }`) | Hanya melihat miliknya sendiri (`0` data milik orang lain) |
| `item:buat` (`buatItemMilik`) | `401` / Redirect `/masuk` | Ya (`pemilikId` diisi dari sesi server) | Hanya membuat atas `pemilikId` sendiri |
| `item:hapus` (`DELETE /api/v1/items/[id]`) | `401 Unauthorized` | `204 No Content` | `404 Not Found` |
| `item:hapus_aksi` (Server Action `hapusItem`) | `{ status: "unauthenticated" }` | `{ status: "ok" }` | `{ status: "not_found" }` |

### Aturan Kepemilikan Objek dan Kode Status Penolakan
- **Kolom kepemilikan**: Model `VaultItem` pada `prisma/schema.prisma` menyimpan relasi `pemilikId String?` yang merujuk ke `User.id` dengan `onDelete: Cascade` serta indeks `@@index([pemilikId])`.
- **Aturan mutasi & pembacaan**: Seluruh fungsi pada `lib/layanan/item.ts` (`daftarItemMilik`, `buatItemMilik`, `hapusItemMilik`) wajib menerima parameter `p: PenggunaSesi` hasil verifikasi server (`lib/dal.ts`) dan selalu menyertakan syarat `pemilikId: p.id`. Tidak ada peran yang boleh melewati aturan kepemilikan ini.
- **Kode status penolakan**:
  - **`401 Unauthorized`** (`application/problem+json`) atau redirect ke `/masuk`: permintaan tidak memiliki sesi valid (tamu / cookie palsu / sesi kedaluwarsa).
  - **`404 Not Found`** (`application/problem+json`) atau `{ status: "not_found" }`: ID item tidak ditemukan **atau** item tersebut milik pengguna lain (mencegah kebocoran keberadaan ID / *resource enumeration*).
  - **`422 Unprocessable Content`**: format ID pada path/input tidak valid.

---

## 3. Penegakan di Server

> **Butir yang dibahas:**
> - Daftar pintu masuk (halaman, Server Action, Route Handler) beserta pemeriksaan sesi, izin, dan kepemilikan
> - Peran `proxy.ts` dan hasil uji cookie palsu

### a. Daftar Pintu Masuk dan Penegakan Akses di Server

| Pintu Masuk | Berkas | Jenis | Pemeriksaan Sesi | Pemeriksaan Kepemilikan / Izin |
| --- | --- | --- | --- | --- |
| Lapis DAL Sesi | `lib/dal.ts` (`server-only`) | Data Access Layer | `ambilSesi()` dibungkus React `cache()`, memanggil `auth.api.getSession({ headers: await headers() })`; `sesiWajib()` redirect ke `/masuk` bila `null`. | Mengembalikan `{ id: sesi.user.id }` yang terverifikasi kriptografis di database. |
| Layanan Item | `lib/layanan/item.ts` (`server-only`) | Service Layer | Wajib menerima `PenggunaSesi` dari pemanggil server. | Seluruh kueri Prisma (`findMany`, `create`, `deleteMany`) memaksa filter `pemilikId: p.id`. |
| Halaman Dasbor | `app/dasbor/page.tsx` | Server Component | Memanggil `sesiWajib()` di dalam `<Suspense>`. | Memanggil `daftarItemMilik(pengguna)` sehingga hanya merender item milik sesi aktif. |
| Aksi Hapus Item | `app/dasbor/actions.ts` | Server Action | Memanggil `ambilSesi()`; bila `null` mengembalikan `{ status: "unauthenticated" }`. | Validasi Zod `idSchema`, lalu `hapusItemMilik(pengguna, id)` (`deleteMany` dengan `where: { id, pemilikId: p.id }`). |
| Aksi Autentikasi | `app/(auth)/actions.ts` | Server Action | `daftar`, `masuk`, `keluar` berjalan di server dengan validasi Zod. | Menolak input tak valid dengan pesan netral; `redirect()` dijalankan di luar blok `try...catch`. |
| Hapus Item API | `app/api/v1/items/[id]/route.ts` | Route Handler (`DELETE`) | Memanggil `ambilSesi()`; bila `null` mengembalikan `401` RFC 9457 (`application/problem+json`). | Validasi `params` (`await context.params`), lalu `hapusItemMilik(pengguna, id)`; bila `false` mengembalikan `404`, bila `true` memanggil `revalidateTag("items", "max")` dan mengembalikan `204`. |
| Handler Better Auth | `app/api/auth/[...all]/route.ts` | Route Handler (`GET`, `POST`) | Dikelola langsung oleh `toNextJsHandler(auth)`. | Menangani siklus sesi, hashing `scrypt`, dan rate limiting. |

### b. Peran `proxy.ts` dan Hasil Uji Cookie Palsu
- **Peran `proxy.ts`**: Berfungsi sebagai **pengalihan optimistik** (*optimistic redirect*) yang memeriksa keberadaan cookie sesi menggunakan `getSessionCookie(request)` dari `better-auth/cookies` pada rute terproteksi (`/dasbor/:path*`) dan mengarahkan pengguna tanpa cookie ke `/masuk` lebih cepat sebelum merender halaman.
- **Bukan pengaman tunggal (referensi CVE-2025-29927)**: `proxy.ts` hanya mengecek *keberadaan* cookie, tidak memverifikasi isi/tanda tangan token di database. Jika suatu lapisan middleware/proxy dilewati atau pengguna menyisipkan cookie palsu, lapisan `lib/dal.ts` (`ambilSesi()` / `sesiWajib()`) tetap memverifikasi token sesi ke tabel `Session` di PostgreSQL.
- **Hasil uji cookie palsu**:
  - Ketika permintaan dikirim dengan cookie sesi palsu (mis. `Cookie: better-auth.session_token=palsu123`), `proxy.ts` meloloskan permintaan karena cookie ada, **namun** `auth.api.getSession()` di `lib/dal.ts` gagal menemukan token tersebut di tabel `Session` dan mengembalikan `null`.
  - Akibatnya, `GET /dasbor` tetap dialihkan ke `/masuk` oleh `sesiWajib()`, dan `DELETE /api/v1/items/{id}` tetap ditolak dengan status **`401 Unauthorized`** (`application/problem+json`).

---

## 4. Bukti Uji Akses Tidak Sah

> **Butir yang dibahas:**
> - Tabel skenario: peran, permintaan, status diharapkan, status aktual
> - Keluaran `npx vitest run` (seluruh uji lulus)
> - Keluaran uji regresi saat filter kepemilikan dilepas sementara
> - Keluaran `curl` 401, 403/404, 200/204 dan hasil uji injeksi `role=ADMIN`

### a. Tabel Skenario Pengujian Isolasi Akses & Kepemilikan

Data uji sintetis disiapkan pada basis data uji terpisah `produk_test` melalui `tests/data-uji.ts` (Pengguna A `uji-a@contoh.test` sebagai pemilik `itemA`, dan Pengguna B `uji-b@contoh.test` sebagai pengguna lain):

| No | Aktor / Peran | Permintaan / Aksi | Status Diharapkan | Status Aktual | Hasil |
| --- | --- | --- | --- | --- | --- |
| 1 | Tamu (`null`) | `DELETE /api/v1/items/[itemA.id]` | `401` (`application/problem+json`), baris DB tetap `1` | `401`, baris DB `1` | LULUS |
| 2 | Pengguna Lain / IDOR (B) | `DELETE /api/v1/items/[itemA.id]` | `404` (`application/problem+json`), baris DB tetap `1` | `404`, baris DB `1` | LULUS |
| 3 | Pemilik Sah (A) | `DELETE /api/v1/items/[itemA.id]` | `204` (tanpa body), baris DB menjadi `0` | `204`, baris DB `0` | LULUS |
| 4 | Tamu (`null`) | Server Action `hapusItem(FormData(itemA.id))` | `{ status: "unauthenticated" }`, baris DB tetap `1` | `"unauthenticated"`, baris DB `1` | LULUS |
| 5 | Pengguna Lain / IDOR (B) | Server Action `hapusItem(FormData(itemA.id))` | `{ status: "not_found" }`, baris DB tetap `1` | `"not_found"`, baris DB `1` | LULUS |
| 6 | Pemilik Sah (A) | Server Action `hapusItem(FormData(itemA.id))` | `{ status: "ok" }`, baris DB menjadi `0` | `"ok"`, baris DB `0` | LULUS |

### b. Keluaran `npx vitest run` (Seluruh Uji Lulus)

```text
 RUN  v5.1.2 C:/PEMWEB/tugas1

 ✓ tests/api/users.test.ts (8 tests) 1072ms
 ✓ tests/api/users-id.test.ts (7 tests) 284ms
 ✓ tests/aksi/hapus-item.test.ts (3 tests) 245ms
 ✓ tests/api/aksesitem.test.ts (3 tests) 209ms
 ✓ tests/eksternal/cuaca.test.ts (4 tests) 35ms
 ✓ tests/vault/password-policy.test.ts (5 tests) 12ms
 ✓ tests/api/cuaca.test.ts (2 tests) 9ms

 Test Files  7 passed (7)
      Tests  32 passed (32)
```

### c. Bukti Uji Regresi Saat Filter Kepemilikan (`pemilikId: p.id`) Dilepas Sementara

Untuk membuktikan bahwa rangkaian uji Vitest benar-benar mendeteksi celah IDOR, syarat `pemilikId: p.id` pada `hapusItemMilik()` di `lib/layanan/item.ts` sempat dilepas sementara (`where: { id }` saja), lalu dijalankan `npx vitest run`:

- **Hasil saat syarat dilepas (GAGAL sesuai harapan uji regresi)**:
  - `tests/api/aksesitem.test.ts` — skenario `pengguna lain / IDOR (B)` **FAIL**: `expected 204 to be 404` (item milik A berhasil terhapus oleh B).
  - `tests/aksi/hapus-item.test.ts` — skenario `menolak percobaan IDOR oleh pengguna lain (B)` **FAIL**: `expected 'ok' to be 'not_found'` (baris di DB menjadi `0`).
- **Hasil setelah syarat `pemilikId: p.id` dikembalikan**: seluruh uji kembali **PASS** (`32 passed (32)`).

### d. Uji Permintaan `curl` dan Uji Injeksi `role=ADMIN`

- **Permintaan tanpa sesi (`401 Unauthorized`)**:
  ```powershell
  curl.exe -i -X DELETE http://localhost:3000/api/v1/items/cmw3m55d800001kph4zwyazsc
  ```
  Respons: `HTTP/1.1 401 Unauthorized` dengan `Content-Type: application/problem+json` dan body Problem Details (`"title": "Unauthorized"`, `"detail": "Autentikasi diperlukan untuk menghapus item."`).
- **Permintaan objek milik pengguna lain (`404 Not Found`)**:
  Saat Pengguna B mengirim `DELETE /api/v1/items/{itemA.id}` dengan sesi valid milik B, server mengembalikan `HTTP/1.1 404 Not Found` (`application/problem+json`, `"detail": "Item tidak ditemukan."`) dan data milik A tetap utuh.
- **Permintaan pemilik sah (`204 No Content`)**:
  Saat Pengguna A mengirim `DELETE /api/v1/items/{itemA.id}` dengan sesi valid milik A, server mengembalikan `HTTP/1.1 204 No Content` tanpa body dan menghapus baris tersebut.
- **Hasil uji injeksi `role=ADMIN`**:
  Ketika field tambahan `role=ADMIN` dikirim pada payload pendaftaran (`/daftar` atau `/api/auth/sign-up/email`), Zod dan Better Auth mengabaikan field `role` karena tidak ada pada skema `daftarSchema` maupun model `User`. Akun yang terbentuk tetap pengguna standar tanpa hak membaca/menghapus objek milik pengguna lain.

---

## 5. Keputusan Teknis

> **Butir yang dibahas:**
> - Pilihan Better Auth atau Auth.js v5 dan konsekuensinya bagi produk bersama
> - `404` atau `403` untuk objek milik pengguna lain, dan alasannya

### a. Pemilihan Better Auth (`1.7.30`) dibanding Auth.js v5
- **Alasan memilih Better Auth**:
  1. **Stabil dan native untuk Next.js App Router + Prisma 7**: Better Auth `1.x` sudah stabil (bukan rilis beta seperti `next-auth@5.0.0-beta`), menyediakan `prismaAdapter` resmi untuk PostgreSQL, serta plugin `nextCookies()` yang otomatis menyinkronkan cookie sesi pada Server Action.
  2. **Sesi stateful & fitur keamanan bawaan sesuai NIST SP 800-63B**: Mendukung *database session* yang dapat langsung dicabut saat logout, hashing `scrypt` bawaan, pengaturan panjang kata sandi `8–128` karakter, serta *rate limiting* bawaan tanpa perlu menulis middleware pembatas percobaan login dari nol.
- **Konsekuensi bagi proyek**:
  - Membutuhkan tabel tambahan di PostgreSQL (`Session`, `Account`, `Verification`) yang dikelola lewat migrasi Prisma (`20261211154000_auth_dan_pemilik`).
  - Setiap verifikasi sesi melakukan pembacaan ke PostgreSQL; hal ini dioptimalkan dengan membungkus `ambilSesi()` menggunakan `cache()` dari React di `lib/dal.ts` agar kueri sesi hanya berjalan sekali per permintaan.

### b. Pilihan `404 Not Found` dibanding `403 Forbidden` untuk Objek Milik Pengguna Lain
- Pada `DELETE /api/v1/items/[id]` dan Server Action `hapusItem`, Veylora memilih **`404 Not Found`** (bukan `403 Forbidden`) ketika Pengguna B mencoba mengakses atau menghapus `VaultItem` milik Pengguna A.
- **Alasan teknis**:
  1. **Mencegah *resource enumeration* (IDOR probing)**: Jika server mengembalikan `403`, penyerang langsung tahu bahwa ID tersebut benar-benar ada di database milik pengguna lain. Dengan `404`, respons untuk "ID tidak ada" dan "ID milik orang lain" identik.
  2. **Operasi atomik di database**: `prisma.vaultItem.deleteMany({ where: { id, pemilikId: p.id } })` memeriksa keberadaan dan kepemilikan dalam satu kueri atomik (`count === 0` → `404`), sehingga bebas dari celah *Time-of-Check to Time-of-Use* (TOCTOU).

---

## 6. Kendala dan Penyelesaian

1. **Perbedaan hak akses user database aplikasi (`veylora_app`) saat menjalankan migrasi**:
   - *Kendala*: Saat menjalankan `prisma migrate` ke `veylora_db` menggunakan akun `veylora_app`, PostgreSQL menolak dengan `ERROR: permission denied for table _prisma_migrations`, sehingga kolom baru (`User.name`, `User.email`) sempat belum muncul di `veylora_db` meskipun sudah diterapkan di basis data uji `produk_test`.
   - *Penyelesaian*: Menerapkan berkas migrasi `prisma/migrations/20261211154000_auth_dan_pemilik/migration.sql` menggunakan akun pemilik/superuser PostgreSQL (`postgres`) serta memberikan hak `SELECT, INSERT, UPDATE, DELETE` ke `veylora_app`, dan menggunakan `select` eksplisit pada kueri Prisma agar tetap aman.
2. **Kompatibilitas aturan tanpa peran `ADMIN` dan standar NIST SP 800-63B**:
   - *Kendala*: Templat modul menyertakan contoh peran `ADMIN`, sedangkan kebutuhan privasi Veylora melarang pengelola melihat data brankas pengguna.
   - *Penyelesaian*: Menerapkan isolasi kepemilikan murni berbasis `pemilikId: p.id` tanpa `additionalFields.role`, serta menerapkan batas panjang kata sandi `8–128` karakter tanpa pemotongan dan pesan galat netral sesuai NIST SP 800-63B.

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan**: Antigravity (AI Coding Assistant di IDE).
- **Perintah utama yang diberikan**:
  1. Memasang dan mengonfigurasi Better Auth `1.x` tanpa peran admin dengan penyesuaian standar NIST SP 800-63B (`lib/auth.ts`, `app/api/auth/[...all]/route.ts`, migrasi `auth-dan-pemilik`).
  2. Mengimplementasikan alur autentikasi Server Action (`app/(auth)/actions.ts`), formulir masuk/daftar (`formmasuk.tsx`, `formdaftar.tsx`), dan tombol keluar (`components/TombolKeluar.tsx`).
  3. Membangun Data Access Layer (`lib/dal.ts`), pengalihan optimistik (`proxy.ts`), layanan berbasis kepemilikan (`lib/layanan/item.ts`), dan halaman `/dasbor`.
  4. Menyusun pengujian isolasi kepemilikan & IDOR (`tests/data-uji.ts`, `tests/api/aksesitem.test.ts`, `tests/aksi/hapus-item.test.ts`), melakukan uji regresi manual, serta merangkum Dokumen Teknis Modul 10 berdasarkan berkas aktual repositori.
- **Bagian yang dibantu**: Penulisan kode konfigurasi Better Auth, DAL, Server Actions, Route Handler `DELETE /api/v1/items/[id]`, pengujian otomatis Vitest, dan penyusunan dokumen teknis ini.
- **Cara memverifikasi**:
  - Memeriksa tipe TypeScript dengan `npx tsc --noEmit` (exit code `0`).
  - Memeriksa kualitas kode dengan `npm run lint` (exit code `0`, 0 error, 0 warning).
  - Menjalankan seluruh uji otomatis pada basis data uji terpisah `produk_test` dengan `npx vitest run` (`7` berkas uji, `32/32` uji lulus).
  - Melakukan uji regresi manual dengan melepas sementara syarat `pemilikId: p.id` untuk memastikan skenario IDOR benar-benar gagal sebelum mengembalikan kodenya.
