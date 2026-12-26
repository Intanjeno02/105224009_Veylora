# Dokumen Teknis Modul 12 — Pengujian Otomatis

```text
Nama/NIM   : Intan Rhevita Arselina Suryana/105224009
Repositori : 105224009_Veylora
Branch     : praktikum-pemweb
```

---

## 1. Strategi Pengujian

Pengujian otomatis pada **Veylora** dirancang menggunakan tiga lapisan (*testing pyramid*) agar setiap jenis risiko — validasi input, logika otorisasi, isolasi basis data, dan alur antarmuka pengguna — diuji pada lapisan yang paling tepat dengan umpan balik cepat dan biaya pemeliharaan rendah.

| Fitur Inti Veylora | Unit Test (Vitest `unit`) | Integration Test (Vitest `integrasi`) | End-to-End Test (Playwright `chromium`) | Skenario Negatif Utama |
|---|---|---|---|---|
| **1. Manajemen Item Vault (`VaultItem`)** | Validasi skema `skemaBuatItem` dengan `z.strictObject` & `.trim().min(3)` (`lib/skema.test.ts`), Server Action `buatItem` dengan mock sesi & DAL (`app/dasbor/actions.test.ts`), enkripsi AES-256-GCM + PBKDF2 (`lib/vault-crypto-config.test.ts`) | Kueri DAL `daftarItemMilik`, `ambilItemMilik`, dan `hapusItemMilik` langsung ke PostgreSQL `produk_uji` (`tests/integrasi/dal-item.test.ts`) | Login `pengguna1` via `/masuk`, isi formulir tambah `VaultItem` di `/dasbor`, pastikan pesan sukses dan heading item tampil (`e2e/item.spec.ts`) | Field `name` 2 karakter/spasi saja, kategori di luar enum, injeksi field asing `pemilikId` (*mass assignment*), akses IDOR ke `item-9002` milik `pengguna2` (`404` tanpa kebocoran judul) |
| **2. Autentikasi & Otorisasi Berbasis Peran (`USER` vs `AUDITOR`)** | Matriks izin `bolehAkses` untuk 19 kombinasi peran, aksi, dan kepemilikan (`lib/otorisasi.test.ts`), Server Action `daftar`/`masuk`/`keluar` dengan pesan galat netral (`app/(auth)/actions.test.ts`) | Isolasi kepemilikan `VaultItem` antar pengguna di basis data uji serta pengujian Route Handler `DELETE /api/v1/items/[id]` & `GET /api/v1/audit/ringkasan` | Pengalihan tamu dari `/dasbor` ke `/masuk`, penolakan `POST /api/v1/items` tanpa sesi (`401`), penolakan `USER` di `/api/v1/audit/ringkasan` (`403`), kontrol positif `AUDITOR` (`200`) (`e2e/akses.spec.ts`) | Akses tanpa sesi (redirect `/masuk` & HTTP `401`), eskalasi peran `USER` ke endpoint khusus `AUDITOR` (`403` tanpa kebocoran email), kredensial salah (pesan netral) |
| **3. Pemeriksaan URL & Layanan Eksternal** | Validasi `checkUrlSchema` (`lib/schemas/check-url-schema.test.ts`), penyimpanan riwayat & pengaturan lokal (`lib/storage-helpers.test.ts`), mock `fetch` untuk `ambilCuaca` & `periksaReputasiUrl` | Uji Route Handler `/api/v1/check-url`, `/api/v1/cuaca`, dan `/api/v1/users` dengan validasi Zod dan respons RFC 9457 Problem Details | Verifikasi aplikasi berjalan utuh dari build produksi (`next build && next start -p 3100`) termasuk cookie sesi, `proxy.ts`, dan header respons | Protokol berbahaya `javascript:`, URL tanpa domain (`localhost`), URL berisi kredensial `user:pass@host`, timeout layanan eksternal (fallback `503` Problem Details) |

### Alasan Pemilihan Lapisan untuk Setiap Fitur
1. **Manajemen Item Vault (`VaultItem`):**
   - **Unit** dipilih untuk `skemaBuatItem`, `buatItem`, dan `vault-crypto` karena sifatnya deterministik/terisolasi sehingga batas panjang input, penolakan `pemilikId` liar, dan *round-trip* enkripsi AES-256-GCM dapat diuji dalam hitungan milidetik.
   - **Integrasi** wajib untuk lapisan DAL (`lib/layanan/item.ts`) karena mock Prisma tidak mampu membuktikan klausa `where: { id, pemilikId: p.id }` benar-benar menyaring baris di PostgreSQL.
   - **E2E** dipilih untuk memastikan jalur lengkap browser → formulir → Server Action → basis data → tampilan `/dasbor` tidak putus.
2. **Autentikasi & Otorisasi Berbasis Peran (`USER` vs `AUDITOR`):**
   - **Unit** memetakan seluruh baris matriks izin `bolehAkses` (19 kombinasi, termasuk semua baris `false`) agar perubahan satu aturan izin langsung terdeteksi.
   - **Integrasi** memastikan endpoint dan Server Action yang memanggil DAL nyata menolak operasi tanpa sesi maupun lintas pengguna.
   - **E2E** wajib untuk membuktikan rantai cookie sesi Better Auth, `proxy.ts`, redirect halaman, dan status HTTP `401`/`403`/`404`/`200` bekerja pada server produksi sebenarnya.
3. **Pemeriksaan URL & Layanan Eksternal:**
   - **Unit** menjaga agar aturan validasi URL (`checkUrlSchema`) dan *fallback* layanan eksternal (`ambilCuaca`, `periksaReputasiUrl`) tetap cepat, terisolasi, dan tidak bergantung pada koneksi internet.
   - **Integrasi** memastikan kontrak HTTP, validasi Zod, dan format RFC 9457 Problem Details pada Route Handler sudah sesuai spesifikasi.
   - **E2E** memvalidasi build produksi tidak mengalami galat saat server melayani permintaan lintas rute dengan variabel lingkungan `.env.test`.

---

## 2. Konfigurasi dan Data Uji

### A. Konfigurasi Project Vitest (`vitest.config.mts`) dan Alasan `fileParallelism: false`
- **`unit`** (`environment: "jsdom"`, `include: ["{lib,app,components}/**/*.test.{ts,tsx}"]`): menguji fungsi murni, skema Zod, utilitas browser (`localStorage`), dan Server Actions yang dependensinya di-mock.
- **`integrasi`** (`environment: "node"`, `include: ["tests/integrasi/**/*.test.ts"]`, `env: testEnv`, `setupFiles: ["./tests/setup-integrasi.ts"]`, `fileParallelism: false`): menguji lapisan DAL langsung ke PostgreSQL `produk_uji`.
- **`api-lama`** (`environment: "node"`, `env: testEnv`, `fileParallelism: false`): menjaga regresi rangkaian uji otomatis dari modul sebelumnya (API Modul 8–9, IDOR/A05 Modul 10–11, kripto, dan deteksi insiden) tetap ikut dijalankan saat `npm run test:cakupan`.
- **Alasan `fileParallelism: false`:** Seluruh berkas uji pada project `integrasi` (dan `api-lama`) berbagi satu basis data PostgreSQL (`produk_uji`) dan memanggil pembersihan tabel (`bersihkanDb()` / `deleteMany()`) pada `beforeEach`. Jika beberapa berkas uji dijalankan paralel, proses pembersihan dari berkas lain dapat menghapus data yang sedang diuji sehingga muncul kegagalan acak (*race condition*). Dengan `fileParallelism: false`, setiap berkas berjalan berurutan dan hasil uji selalu deterministik.

### B. Basis Data Uji Terpisah, Penjaga `DATABASE_URL`, Fixture, dan Seed Sintetis
- **Basis data uji terpisah (`produk_uji`):** Seluruh pengujian otomatis diarahkan ke `produk_uji` melalui `.env.test` (masuk `.gitignore`, tidak pernah di-commit; templat tanpa rahasia tersedia di `.env.test.example`), sehingga basis data pengembangan (`veylora_db`) tidak pernah tersentuh `prisma migrate reset` maupun `deleteMany()`.
- **Penjaga `DATABASE_URL` berlapis:**
  - `scripts/cek-db-uji.ts` (dijalankan di awal `npm run db:uji`) keluar dengan kode `1` apabila berkas `.env.test` tidak ada atau nama basis data pada `DATABASE_URL` tidak memuat `_uji`, tanpa mencetak URL atau sandi.
  - `tests/setup-integrasi.ts` (dipasang lewat `setupFiles` pada project `integrasi`) menjalankan `vi.mock("server-only", () => ({}))`, melempar galat bila `DATABASE_URL` tidak memuat `_uji`, dan memanggil `prisma.$disconnect()` di `afterAll`.
  - Penjaga tambahan pada `tests/fixture.ts` (`bersihkanDb()`), `tests/data-uji.ts`, `tests/api/users.test.ts`, dan `tests/api/users-id.test.ts` juga menolak eksekusi di luar basis data uji (`produk_test` / `*_uji`).
- **Fixture & Seed Sintetis (`tests/fixture.ts` & `prisma/seed-uji.ts`):**
  - `buatAkunUji()` membuat akun menggunakan `auth.api.signUpEmail` agar format hash kata sandi sesuai Better Auth, lalu menetapkan peran (`USER` atau `AUDITOR`) melalui `prisma.user.update`.
  - Data sepenuhnya sintetis (tanpa data pribadi nyata): `pengguna1@uji.local` (`USER`), `pengguna2@uji.local` (`USER`), `auditor@uji.local` (`AUDITOR`) dengan sandi dari `process.env.SANDI_UJI`, serta dua `VaultItem` deterministik: `item-9001` milik `pengguna1` (`"GitHub Pengguna 1"`) dan `item-9002` milik `pengguna2` (`"Rahasia Pengguna 2"`).

### C. Strategi Mocking dan Asersi Persis
- **Mocking terarah (`vi.mock`):**
  - Pada `app/dasbor/actions.test.ts`: me-mock `@/lib/dal`, `@/lib/layanan/item`, dan `next/cache` agar Server Action `buatItem` teruji terisolasi dari basis data dan cache Next.js.
  - Pada `app/(auth)/actions.test.ts`: me-mock `@/lib/auth`, `next/headers`, `next/navigation`, dan `better-auth/api` agar alur validasi, pesan netral, dan `redirect` dapat diverifikasi tanpa sesi HTTP nyata.
  - Pada `tests/setup-integrasi.ts`: me-mock `server-only` menjadi modul kosong agar `tsx`/Vitest dapat mengimpor DAL tanpa menghapus proteksi `import "server-only"` dari kode produksi.
- **Asersi persis (tanpa asersi lemah seperti `toBeTruthy()` atau `waitForTimeout`):**
  - Status HTTP dan hasil logika selalu diperiksa persis: `expect(res.status()).toBe(401)`, `expect(res.status()).toBe(403)`, `expect(res.status()).toBe(404)`, `expect(res.status()).toBe(200)`, `expect(hasil).toBeNull()`, `expect(hasil).toEqual(...)`.
  - Verifikasi pencegahan *mass assignment* & bypass sesi memakai asersi argumen dan panggilan eksak: `expect(mockBuatItemMilik).not.toHaveBeenCalled()` dan `expect(mockBuatItemMilik).toHaveBeenCalledWith({ id: "u-ani", role: "USER" }, ...)`.
  - Verifikasi anti-kebocoran informasi pada respons `403` dan `404` memeriksa isi respons: `expect(text).not.toContain("@uji.local")` dan `expect(text).not.toContain("Rahasia Pengguna 2")`.

### D. Konfigurasi `playwright.config.ts`
- **`setup` project (`testMatch: /.*\.setup\.ts/`):** Menjalankan `e2e/auth.setup.ts` terlebih dahulu untuk login nyata via `/masuk` bagi tiga akun (`pengguna1`, `pengguna2`, `auditor`), memastikan dialihkan ke `/dasbor`, lalu menyimpan cookie sesi ke `playwright/.auth/<akun>.json` (terabaikan Git di `.gitignore`).
- **`chromium` project (`dependencies: ["setup"]`):** Memakai ulang berkas `storageState` tersebut sehingga setiap pengujian tidak mengulang proses login dan eksekusi menjadi cepat serta stabil.
- **`webServer`:** Menjalankan `npm run build && npx next start -p 3100` dengan `timeout: 180_000` dan `reuseExistingServer: !process.env.CI`, memisahkan pengujian E2E dari `next dev` di port `3000` sekaligus menguji hasil build produksi yang sebenarnya.
- Pengaturan tambahan: `workers: 1`, `fullyParallel: false`, `forbidOnly: Boolean(process.env.CI)`, `retries: process.env.CI ? 2 : 0`, `trace: "on-first-retry"`, dan reporter `["list"]` + `["html", { open: "never" }]`.

### E. Keputusan Pilihan Status HTTP `401`, `403`, dan `404`
| Kode Status | Kondisi | Alasan Keamanan dan Kesesuaian Standar |
|---|---|---|
| **`401 Unauthorized`** | Tamu (tanpa cookie sesi / sesi tidak valid) memanggil endpoint privat seperti `POST /api/v1/items` | Mengindikasikan kegagalan **autentikasi** (identitas belum diketahui). Klien diarahkan untuk melakukan login terlebih dahulu. |
| **`403 Forbidden`** | Pengguna sudah login sebagai `USER` (`pengguna1`), tetapi mengakses endpoint khusus `AUDITOR` (`GET /api/v1/audit/ringkasan`) | Mengindikasikan kegagalan **otorisasi berbasis peran (RBAC)**: identitas diketahui, tetapi peran tidak memiliki izin. Respons juga tidak memuat data sensitif (seperti email `@uji.local`). |
| **`404 Not Found`** | Pengguna sudah login sebagai `USER` (`pengguna1`), tetapi meminta objek milik pengguna lain (`GET /api/v1/items/item-9002`) | Mengurangi risiko ***ID enumeration* / kebocoran eksistensi objek (IDOR)**: bila server mengembalikan `403`, penyerang dapat membedakan mana ID milik pengguna lain yang benar-benar ada dan mana yang tidak ada. Dengan `404` (sama seperti ID fiktif) dan tanpa judul `"Rahasia Pengguna 2"`, eksistensi data pengguna lain tetap tersembunyi. |

---

## 3. Hasil Vitest

### A. Keluaran Asli `npm run test:unit` (Checkpoint 2)

```text
> tugas1@0.1.0 test:unit
> vitest run --project unit

 RUN  v5.1.2

 ✓  unit  lib/otorisasi.test.ts (19 tests) 17ms
 ✓  unit  lib/storage-helpers.test.ts (3 tests) 25ms
 ✓  unit  lib/schemas/check-url-schema.test.ts (8 tests) 16ms
 ✓  unit  app/dasbor/actions.test.ts (2 tests) 27ms
 ✓  unit  lib/skema.test.ts (6 tests) 23ms
 ✓  unit  app/(auth)/actions.test.ts (6 tests) 39ms
 ✓  unit  lib/vault-crypto-config.test.ts (5 tests) 1087ms

 Test Files  7 passed (7)
      Tests  49 passed (49)
```

*(Ringkasan: 7 berkas lulus, 49 lulus, 0 gagal.)*

### B. Keluaran Asli `npm run test:integrasi` (Checkpoint 3)

```text
> tugas1@0.1.0 test:integrasi
> vitest run --project integrasi

 RUN  v5.1.2

 ✓  integrasi  tests/integrasi/dal-item.test.ts (3 tests) 1840ms
   ✓ Integration Test DAL VaultItem pada basis data _uji (3)
     ✓ daftarItemMilik hanya mengembalikan item milik pemanggil 984ms
     ✓ ambilItemMilik mengembalikan null saat pengguna1 mencoba mengambil item milik pengguna2 419ms
     ✓ hapusItemMilik oleh pengguna1 terhadap item milik pengguna2 mengembalikan false dan tidak menghapus apa pun 430ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```

*(Ringkasan: 1 berkas lulus, 3 lulus, 0 gagal pada basis data `produk_uji`.)*

### C. Bukti Uji Merah 1 (Unit Test — Manipulasi `pemilikId` di Server Action `buatItem`)

Kontrol keamanan dirusak sementara pada `app/dasbor/actions.ts`: sumber pemilik diubah dari sesi server menjadi `String(formData.get("pemilikId"))`.

```text
 FAIL  unit  app/dasbor/actions.test.ts > Server Action buatItem (unit) > mengambil pemilikId dari sesi server walaupun formulir mengirim pemilikId lain
AssertionError: expected "vi.fn()" to be called with arguments: [ { id: 'u-ani', role: 'USER' }, …(1) ]

Received:
  1st vi.fn() call:
  Array [
    Object {
-     "id": "u-ani",
+     "id": "u-budi",
      "role": "USER",
    },
    ...
  ]

 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 26 passed (27)
```

Setelah sumber pemilik dikembalikan ke sesi server (`sesi`), seluruh unit test kembali hijau.

### D. Bukti Uji Merah 2 (Integration Test — Pelepasan Filter `pemilikId` di `ambilItemMilik`)

Kontrol keamanan dirusak sementara pada `lib/layanan/item.ts`: syarat `pemilikId: p.id` dihapus dari klausa `where` pada `ambilItemMilik`.

```text
 FAIL  integrasi  tests/integrasi/dal-item.test.ts > Integration Test DAL VaultItem pada basis data _uji > ambilItemMilik mengembalikan null saat pengguna1 mencoba mengambil item milik pengguna2
AssertionError: expected { …(9) } to be null
 ❯ tests/integrasi/dal-item.test.ts:53:27
     51|     const hasil = await ambilItemMilik(sesiPengguna1, itemPengguna2.id);
     52|
     53|     expect(hasil).toBeNull();
       |                   ^

 Test Files  1 failed (1)
      Tests  1 failed | 2 passed (3)
```

Setelah filter `pemilikId: p.id` dikembalikan, `npm run test:integrasi` kembali lulus (`3 passed`, `0 failed`).

---

## 4. Hasil Playwright

### A. Keluaran Asli `npm run e2e` / `npx playwright test` (Checkpoint 4)

```text
Running 9 tests using 1 worker

  ok 1 [setup] › e2e\auth.setup.ts:13:3 › autentikasi pengguna1 (1.9s)
  ok 2 [setup] › e2e\auth.setup.ts:13:3 › autentikasi pengguna2 (800ms)
  ok 3 [setup] › e2e\auth.setup.ts:13:3 › autentikasi auditor (775ms)
  ok 4 [chromium] › e2e\akses.spec.ts:4:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /dasbor tanpa login dialihkan ke /masuk (415ms)
  ok 5 [chromium] › e2e\akses.spec.ts:14:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › POST /api/v1/items tanpa login mengembalikan 401 (244ms)
  ok 6 [chromium] › e2e\akses.spec.ts:28:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /api/v1/audit/ringkasan sebagai pengguna1 (USER) mengembalikan 403 tanpa membocorkan email (164ms)
  ok 7 [chromium] › e2e\akses.spec.ts:42:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /api/v1/items/item-9002 sebagai pengguna1 mengembalikan 404 tanpa membocorkan judul item pengguna2 (67ms)
  ok 8 [chromium] › e2e\akses.spec.ts:56:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /api/v1/audit/ringkasan sebagai auditor (AUDITOR) mengembalikan 200 (kontrol positif) (246ms)
  ok 9 [chromium] › e2e\item.spec.ts:6:3 › Alur E2E Tambah VaultItem pada /dasbor › pengguna1 menambah item lewat formulir dan item langsung tampil di dasbor (805ms)

  9 passed (31.5s)
```

*(Dieksekusi dengan `CI=1` pada build produksi `next start -p 3100`; `playwright/.auth/` terabaikan Git.)*

### B. Tabel Skenario Akses Tidak Sah & Alur Utama E2E

| Permintaan / Skenario | Akun | Status / Hasil Diharapkan | Status / Hasil Aktual | Hasil |
|---|---|---|---|---|
| Setup autentikasi (`e2e/auth.setup.ts`) | `pengguna1`, `pengguna2`, `auditor` | Login via `/masuk`, dialihkan ke `/dasbor`, `storageState` tersimpan | 3/3 dialihkan ke `/dasbor` dan cookie tersimpan di `playwright/.auth/*.json` | **LULUS** |
| `GET /dasbor` | Tanpa login (tamu) | Dialihkan ke `/masuk` | Dialihkan ke `/masuk` | **LULUS** |
| `POST /api/v1/items` | Tanpa login (tamu) | HTTP `401` | HTTP `401` | **LULUS** |
| `GET /api/v1/audit/ringkasan` | `pengguna1` (`USER`) | HTTP `403`, body tidak memuat `@uji.local` | HTTP `403`, tidak ada kebocoran email | **LULUS** |
| `GET /api/v1/items/item-9002` | `pengguna1` (`USER`) | HTTP `404`, body tidak memuat `"Rahasia Pengguna 2"` | HTTP `404`, tidak ada kebocoran judul item pengguna lain | **LULUS** |
| `GET /api/v1/audit/ringkasan` | `auditor` (`AUDITOR`) | HTTP `200`, `data.totalPengguna === 3` (kontrol positif) | HTTP `200`, `data.totalPengguna === 3` | **LULUS** |
| Formulir tambah `VaultItem` di `/dasbor` | `pengguna1` (`USER`) | Pesan `"Item berhasil ditambahkan."` dan heading `"GitLab E2E"` tampil | Pesan sukses & heading `"GitLab E2E"` tampil | **LULUS** |

### C. Tangkapan Layar Laporan HTML

- `[ISI: Tangkapan layar laporan HTML Playwright (buka playwright-report/index.html atau jalankan npx playwright show-report)]`
- `[ISI: Tangkapan layar laporan HTML cakupan v8 (buka coverage/index.html)]`

---

## 5. Cakupan Kode dan Audit Dependensi

### A. Ringkasan Laporan Cakupan (`npm run test:cakupan`)

Total keseluruhan: **22 berkas uji lulus, 110/110 uji lulus** (7 berkas `unit` = 49 uji, 1 berkas `integrasi` = 3 uji, 14 berkas `api-lama` = 58 uji), dengan `exit code 0`.

```text
 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   78.11 |    67.18 |   74.15 |   78.36 |
 app/(auth)        |    91.3 |       70 |     100 |    91.3 |
  actions.ts       |    91.3 |       70 |     100 |    91.3 | 66,97
 app/dasbor        |    91.3 |     62.5 |     100 |    91.3 |
  actions.ts       |    91.3 |     62.5 |     100 |    91.3 | 47,81
 lib               |   67.95 |    60.68 |   60.41 |   67.85 |
  ...nt-storage.ts |       0 |        0 |       0 |       0 | 4-30
  auth-demo.ts     |       0 |      100 |     100 |       0 | 7
  dal.ts           |   26.66 |       20 |      25 |   28.57 | 15,23-49
  ...si-insiden.ts |   97.95 |    82.75 |     100 |   97.72 | 73
  ...ry-storage.ts |      88 |       70 |     100 |      88 | 15,41,73
  log-keamanan.ts  |   66.66 |       50 |     100 |   66.66 | 57-59
  otorisasi.ts     |     100 |    93.75 |     100 |     100 | 31
  session.ts       |       0 |        0 |       0 |       0 | 4-67
  ...gs-storage.ts |   86.66 |       80 |     100 |   86.66 | 19,51
  skema-item.ts    |     100 |      100 |     100 |     100 |
  ...rage-value.ts |      16 |     7.14 |    9.09 |   16.66 | 8-36,53-68
  vault-config.ts  |    87.5 |    76.19 |     100 |    87.5 | ...80,111,127,154
  vault-crypto.ts  |     100 |      100 |     100 |     100 |
 lib/api           |    92.3 |    62.96 |      90 |    92.3 |
  ...em-details.ts |    92.3 |    62.96 |      90 |    92.3 | 147,195
 lib/eksternal     |    90.9 |    77.08 |     100 |    90.9 |
  cuaca.ts         |     100 |       80 |     100 |     100 | 26,55
  reputasi-url.ts  |   85.29 |    76.31 |     100 |   85.29 | 53-55,92-93
 lib/kripto        |   90.24 |    81.39 |   93.33 |   91.35 |
  ...emen-kunci.ts |    97.5 |    81.25 |     100 |    97.5 | 155
  tanda-tangan.ts  |   83.33 |    81.48 |   83.33 |   85.36 | ...33,150,169,192
 lib/layanan       |      50 |     12.5 |   66.66 |      50 |
  item.ts          |   85.71 |     12.5 |      80 |   85.71 | 96
  users.ts         |       0 |      100 |       0 |       0 | 22-41
 lib/schemas       |   94.44 |      100 |     100 |   94.44 |
  ...url-schema.ts |     100 |      100 |     100 |     100 |
  login-schema.ts  |       0 |      100 |     100 |       0 | 3
  ...ser-schema.ts |     100 |      100 |     100 |     100 |
-------------------|---------|----------|---------|---------|-------------------
```

- **Lines:** `78.36%` (ambang minimal `70%` — **LULUS**)
- **Branches:** `67.18%` (ambang minimal `60%` — **LULUS**)
- **Statements:** `78.11%` | **Functions:** `74.15%`

**Analisis baris yang belum tercakup:**
- `lib/account-storage.ts`, `lib/auth-demo.ts`, `lib/session.ts`, `lib/use-local-storage-value.ts`: utilitas penyimpanan browser/demo lama dari milestone awal yang bergantung pada hook React `useSyncExternalStore` dan bukan jalur otorisasi server utama.
- `lib/dal.ts` (baris 15, 23–49): cabang runtime `auth.api.getSession` di-mock pada unit test dan dijalankan secara nyata pada alur Playwright E2E (cakupan Playwright tidak digabungkan ke laporan v8 Vitest).
- `lib/layanan/users.ts` (baris 22–41): fungsi berbasis direktif `"use cache"` yang memerlukan runtime Next.js Cache Components.
- `app/(auth)/actions.ts` (baris 66, 97) dan `app/dasbor/actions.ts` (baris 47, 81): cabang *re-throw* untuk galat tak terduga di luar `APIError`/validasi normal.
- `lib/layanan/item.ts` (baris 96): cabang `cariItemMilik` / nilai default opsional saat `buatItemMilik`.

### B. Keluaran `npm audit` dan Tindak Lanjut (`docs/bukti/audit-modul-12.txt`)

1. **Sebelum perbaikan (`next@16.4.0`):** `npm audit --omit=dev --audit-level=high` menemukan **2 kerentanan** (1 *moderate* pada `semver`, 1 ***critical*** pada `next`).
2. **Alasan tindak lanjut:** Kerentanan tingkat *critical* pada framework inti (`next`) berada langsung pada jalur produksi sehingga tidak boleh dibiarkan atau ditutup dengan `npm audit fix --force` (yang berisiko menaikkan versi mayor secara tidak terkendali). Solusi paling aman adalah memperbarui `next` pada minor yang sama dari `16.4.0` ke **`16.5.3`**, lalu memverifikasi ulang seluruh pengujian dan `next build`.
3. **Sesudah perbaikan (`docs/bukti/audit-modul-12.txt`, `exit code 0`):**

```text
found 0 vulnerabilities
```

### C. Konfigurasi Dependabot (`.github/dependabot.yml`)

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5
```

Dependabot dijadwalkan mingguan untuk ekosistem `npm` di direktori `/` dengan batas maksimal 5 pull request terbuka agar pembaruan keamanan rutin terpantau tanpa membanjiri repositori.

---

## 6. Kendala dan Penyelesaian

1. **Bentrok biner `dotenv` v18 dengan `dotenv-cli`:** Pemasangan paket `dotenv` (dipakai oleh `playwright.config.ts`) menimpa biner CLI `dotenv` milik `dotenv-cli` sehingga perintah `dotenv -e .env.test -- ...` gagal. **Penyelesaian:** Mengubah pemanggilan di `package.json` (`db:uji`, `db:test`) menjadi `dotenv-cli -e .env.test -- ...`.
2. **Penjaga uji lama (Modul 9–10) hanya menerima `produk_test`:** Setelah `.env.test` diarahkan ke `produk_uji`, berkas uji lama (`tests/data-uji.ts`, `tests/api/users.test.ts`, `tests/api/users-id.test.ts`, `tests/aksi/hapus-item.test.ts`) menolak berjalan. **Penyelesaian:** Memperluas penjaga pada `tests/data-uji.ts`, `tests/api/users.test.ts`, dan `tests/api/users-id.test.ts` agar menerima `produk_test` maupun `*_uji` sambil tetap menolak basis data pengembangan `veylora_db`.
3. **Kerentanan `critical` pada `next@16.4.0`:** Terdeteksi oleh `npm audit --omit=dev --audit-level=high`. **Penyelesaian:** Memperbarui `next` ke `16.5.3` (tanpa kenaikan versi mayor dan tanpa `npm audit fix --force`) hingga audit menghasilkan `found 0 vulnerabilities` (exit code `0`).
4. **Penolakan Prisma Migrate terhadap agen AI:** Saat `npm run db:uji` dijalankan oleh agen AI, Prisma menolak `prisma migrate reset --force`. **Penyelesaian:** Mematuhi batas keselamatan (tidak mengakali penolakan); mahasiswa menjalankan `npm run db:uji` langsung dari terminal lokal pada basis data `produk_uji`.
5. **Gangguan jaringan (`ECONNRESET`) saat mengunduh Chrome Headless Shell:** Terjadi sekali pada progres 90%, kemudian Playwright mengulang otomatis hingga unduhan selesai 100%.

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity (asisten pengkodean berbasis AI).
- **Perintah utama:**
  1. Menyiapkan konfigurasi Vitest dua project (`unit`, `integrasi` + `api-lama`), cakupan v8, penjaga basis data `_uji`, `.env.test.example`, dan `.github/dependabot.yml`.
  2. Menyusun unit test (`skema`, `otorisasi`, Server Actions `buatItem` & autentikasi, `checkUrlSchema`, `vault-crypto`/`vault-config`, storage helper) dan integration test DAL (`tests/integrasi/dal-item.test.ts`).
  3. Menyusun konfigurasi & skenario Playwright E2E (`setup`, tambah item di `/dasbor`, serta uji akses tidak sah `401`/`403`/`404` dan kontrol positif `200`).
  4. Menjalankan audit dependensi (`npm audit --omit=dev --audit-level=high`), memperbarui `next` ke `16.5.3`, dan menyusun dokumen teknis `docs/praktikum/modul-12.md`.
- **Bagian yang digunakan:** Berkas konfigurasi (`vitest.config.mts`, `playwright.config.ts`, `.github/dependabot.yml`, `scripts/cek-db-uji.ts`), fixture & seed sintetis (`tests/fixture.ts`, `prisma/seed-uji.ts`), berkas uji unit/integrasi/E2E, serta penyusunan `docs/praktikum/modul-12.md`.
- **Cara memverifikasinya:**
  1. **Uji Merah (merusak kontrol dengan sengaja):** Mengubah sementara sumber `pemilikId` di `app/dasbor/actions.ts` menjadi `formData.get("pemilikId")` (**Uji Merah 1** — gagal sesuai harapan) dan menghapus sementara filter `pemilikId: p.id` di `lib/layanan/item.ts` (**Uji Merah 2** — gagal sesuai harapan), lalu mengembalikan kode dan menjalankan ulang hingga seluruh uji kembali hijau.
  2. **Eksekusi penuh seluruh pengujian & pemeriksa statis:** Menjalankan `npm run test:unit`, `npm run test:integrasi`, `npm run test:cakupan` (22 berkas, 110/110 lulus; Lines `78.36%`, Branches `67.18%`), `npm run db:uji` (dijalankan langsung oleh mahasiswa pada `produk_uji`), `npx playwright test` dengan `CI=1` (9/9 lulus), `npx tsc --noEmit` (0 error), `npm run lint` (0 error, 0 warning), dan `npm audit --omit=dev --audit-level=high` (`found 0 vulnerabilities`, exit code `0`).
