# Dokumen Teknis Modul 12 — Pengujian Otomatis

```text
Nama/NIM   : Intan Rhevita Arselina Suryana/105224009
Repositori : 105224009_Veylora
Branch     : praktikum-pemweb
```

---

## 1. Strategi Pengujian

Pengujian otomatis pada **Veylora** dibagi ke dalam tiga lapisan (piramida pengujian) agar kesalahan validasi, logika otorisasi, isolasi basis data, dan alur antarmuka pengguna dapat dideteksi sedini mungkin dengan biaya eksekusi yang proporsional.

| Fitur Inti Veylora | Unit Test (Vitest `unit`) | Integration Test (Vitest `integrasi`) | End-to-End Test (Playwright `chromium`) | Skenario Negatif Utama |
|---|---|---|---|---|
| **1. Manajemen Item Vault (`VaultItem`)** | Validasi skema `skemaBuatItem` (`lib/skema.test.ts`), Server Action `buatItem` dengan mock sesi & DAL (`app/dasbor/actions.test.ts`), enkripsi AES-256-GCM + PBKDF2 (`lib/vault-crypto-config.test.ts`) | Kueri DAL `daftarItemMilik`, `ambilItemMilik`, `hapusItemMilik` langsung ke PostgreSQL `produk_uji` (`tests/integrasi/dal-item.test.ts`) | Login `pengguna1` via `/masuk`, isi formulir tambah `VaultItem` di `/dasbor`, pastikan item muncul di daftar (`e2e/item.spec.ts`) | Field `name` 2 karakter/spasi, kategori ilegal, field asing `pemilikId` (mass assignment), akses IDOR ke `item-9002` milik `pengguna2` (404 tanpa kebocoran judul) |
| **2. Autentikasi & Otorisasi Berbasis Peran (`USER` vs `AUDITOR`)** | Matriks izin `bolehAkses` untuk 19 kombinasi peran/aksi/kepemilikan (`lib/otorisasi.test.ts`), Server Action `daftar`/`masuk`/`keluar` dengan pesan galat netral (`app/(auth)/actions.test.ts`) | Isolasi kepemilikan `VaultItem` antar pengguna di basis data uji serta uji akses `DELETE /api/v1/items/[id]` & `GET /api/v1/audit/ringkasan` | Pengalihan tamu dari `/dasbor` ke `/masuk`, penolakan `POST /api/v1/items` tanpa sesi (401), penolakan `USER` di `/api/v1/audit/ringkasan` (403), kontrol positif `AUDITOR` (200) (`e2e/akses.spec.ts`) | Akses tanpa sesi (redirect `/masuk` & HTTP 401), eskalasi peran `USER` ke endpoint `AUDITOR` (403 tanpa bocor email), kredensial salah (pesan netral) |
| **3. Pemeriksaan URL & Layanan Eksternal** | Validasi `checkUrlSchema` (`lib/schemas/check-url-schema.test.ts`), penyimpanan riwayat/pengaturan lokal (`lib/storage-helpers.test.ts`), mock fetch `ambilCuaca` & `periksaReputasiUrl` | Uji Route Handler `/api/v1/check-url`, `/api/v1/cuaca`, `/api/v1/users` dengan validasi Zod dan RFC 9457 Problem Details | Verifikasi server produksi Next.js berjalan utuh dengan `next build && next start -p 3100` dan header/CSP aktif | Protokol `javascript:`, URL dengan kredensial `user:pass@host`, timeout layanan eksternal (fallback 503 Problem Details) |

### Alasan Pemilihan Lapisan Pengujian
1. **Unit Test** dipilih untuk fungsi murni (skema Zod `z.strictObject`, matriks `bolehAkses`, enkripsi `vault-crypto`) dan Server Actions yang dependensi luarnya di-mock (`vi.mock`). Eksekusinya sangat cepat (milidetik) dan langsung mengisolasi logika bisnis.
2. **Integration Test** dipilih untuk lapisan DAL (`lib/layanan/item.ts`) dan Route Handler agar kueri Prisma (`where: { id, pemilikId: p.id }`) benar-benar dieksekusi pada PostgreSQL nyata (`produk_uji`), bukan sekadar mock.
3. **End-to-End Test (Playwright)** dipilih untuk memverifikasi integrasi penuh browser + cookie sesi Better Auth + `proxy.ts` + Server Component + Route Handler pada hasil build produksi (`next start -p 3100`).

---

## 2. Konfigurasi dan Data Uji

- **Alasan `fileParallelism: false` pada project `integrasi`:** Seluruh berkas uji integrasi berbagi satu basis data PostgreSQL (`produk_uji`) dan menjalankan `bersihkanDb()` pada `beforeEach`. Jika berkas berjalan paralel, satu berkas uji dapat menghapus baris yang sedang dipakai berkas lain (*race condition*). Dengan `fileParallelism: false`, berkas berjalan berurutan sehingga hasil uji deterministik.
- **Basis data uji terpisah (`produk_uji`):** Basis data pengembangan (`veylora_db`) tidak boleh tercampur atau terhapus oleh `prisma migrate reset` dan `deleteMany()`. Seluruh pengujian otomatis diarahkan ke `produk_uji` melalui `.env.test` (tidak di-commit ke Git; contohnya disediakan di `.env.test.example`).
- **Penjaga basis data uji (`scripts/cek-db-uji.ts` & `tests/setup-integrasi.ts`):** Kedua penjaga memeriksa `process.env.DATABASE_URL` dan langsung menggagalkan eksekusi (exit code `1` / `throw Error`) bila `.env.test` tidak ada atau nama basis data tidak memuat `_uji`, tanpa mencetak URL/sandi ke konsol.
- **Fixture sintetis (`tests/fixture.ts` & `prisma/seed-uji.ts`):** Menyediakan `bersihkanDb()`, `buatAkunUji()` (membuat akun lewat `auth.api.signUpEmail` lalu menyetel peran via `prisma.user.update`), dan `buatItemUji()`. Seluruh akun memakai domain rekaan `@uji.local` (`pengguna1@uji.local`, `pengguna2@uji.local`, `auditor@uji.local`) dengan sandi dari `process.env.SANDI_UJI` dan item sintetis `item-9001` (milik `pengguna1`) serta `item-9002` (milik `pengguna2`).
- **`storageState` (`e2e/auth.setup.ts`):** Project `setup` melakukan login nyata melalui `/masuk` sekali per akun dan menyimpan cookie sesi ke `playwright/.auth/<akun>.json` (terdaftar di `.gitignore`). Pengujian di project `chromium` memakai ulang `storageState` tersebut agar eksekusi cepat dan tidak mengulang login di setiap skenario.
- **`webServer` (`playwright.config.ts`):** Menjalankan `npm run build && npx next start -p 3100` dengan `timeout: 180_000` dan `reuseExistingServer: !process.env.CI` sehingga E2E menguji build produksi pada port terpisah `3100` (tidak bentrok dengan `next dev` di port `3000`).

---

## 3. Hasil Vitest

### A. Keluaran Asli `npm run test:unit` (Checkpoint 2)

```text
> tugas1@0.1.0 test:unit
> vitest run --project unit

 RUN  v5.1.2

 ✓  unit  lib/otorisasi.test.ts (19 tests) 14ms
 ✓  unit  lib/skema.test.ts (6 tests) 16ms
 ✓  unit  app/dasbor/actions.test.ts (2 tests) 22ms
 ✓  unit  lib/schemas/check-url-schema.test.ts (8 tests) 16ms
 ✓  unit  lib/storage-helpers.test.ts (3 tests) 25ms
 ✓  unit  app/(auth)/actions.test.ts (6 tests) 39ms
 ✓  unit  lib/vault-crypto-config.test.ts (5 tests) 1087ms

 Test Files  7 passed (7)
      Tests  49 passed (49)
```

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

### C. Bukti Uji Merah 1 (Unit Test — Manipulasi `pemilikId` di Server Action `buatItem`)

Mutasi sementara pada `app/dasbor/actions.ts`: sumber pemilik diubah dari sesi server menjadi `String(formData.get("pemilikId"))`.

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

Setelah kode dikembalikan ke sumber sesi server (`sesi`), seluruh unit test kembali hijau.

### D. Bukti Uji Merah 2 (Integration Test — Pelepasan Filter `pemilikId` di `ambilItemMilik`)

Mutasi sementara pada `lib/layanan/item.ts`: syarat `pemilikId: p.id` dihapus dari `where` pada `ambilItemMilik`.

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

Setelah filter `pemilikId: p.id` dikembalikan, seluruh integration test kembali hijau (`3 passed`).

---

## 4. Hasil Playwright

### A. Keluaran Asli `npx playwright test` (Checkpoint 4)

```text
Running 9 tests using 1 worker

  ok 1 [setup] › e2e\auth.setup.ts:13:3 › autentikasi pengguna1 (3.0s)
  ok 2 [setup] › e2e\auth.setup.ts:13:3 › autentikasi pengguna2 (754ms)
  ok 3 [setup] › e2e\auth.setup.ts:13:3 › autentikasi auditor (736ms)
  ok 4 [chromium] › e2e\akses.spec.ts:4:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /dasbor tanpa login dialihkan ke /masuk (391ms)
  ok 5 [chromium] › e2e\akses.spec.ts:14:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › POST /api/v1/items tanpa login mengembalikan 401 (273ms)
  ok 6 [chromium] › e2e\akses.spec.ts:28:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /api/v1/audit/ringkasan sebagai pengguna1 (USER) mengembalikan 403 tanpa membocorkan email (150ms)
  ok 7 [chromium] › e2e\akses.spec.ts:42:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /api/v1/items/item-9002 sebagai pengguna1 mengembalikan 404 tanpa membocorkan judul item pengguna2 (57ms)
  ok 8 [chromium] › e2e\akses.spec.ts:56:3 › Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200) › GET /api/v1/audit/ringkasan sebagai auditor (AUDITOR) mengembalikan 200 (kontrol positif) (153ms)
  ok 9 [chromium] › e2e\item.spec.ts:6:3 › Alur E2E Tambah VaultItem pada /dasbor › pengguna1 menambah item lewat formulir dan item langsung tampil di dasbor (761ms)

  9 passed (32.6s)
```

### B. Tabel Skenario E2E (Diharapkan vs Aktual)

| Skenario | Akun | Status / Hasil Diharapkan | Status / Hasil Aktual | Hasil |
|---|---|---|---|---|
| Setup autentikasi 3 akun (`pengguna1`, `pengguna2`, `auditor`) | 3 akun sintetis | Login via `/masuk`, redirect ke `/dasbor`, simpan `playwright/.auth/*.json` | Redirect ke `/dasbor` & `storageState` tersimpan (3/3) | **LULUS** |
| `GET /dasbor` | Tanpa login | Dialihkan ke `/masuk` | Dialihkan ke `/masuk` | **LULUS** |
| `POST /api/v1/items` | Tanpa login | HTTP `401` | HTTP `401` | **LULUS** |
| `GET /api/v1/audit/ringkasan` | `pengguna1` (`USER`) | HTTP `403`, respons tidak memuat `@uji.local` | HTTP `403`, tidak ada kebocoran email | **LULUS** |
| `GET /api/v1/items/item-9002` | `pengguna1` (`USER`) | HTTP `404`, respons tidak memuat `"Rahasia Pengguna 2"` | HTTP `404`, tidak ada kebocoran judul item | **LULUS** |
| `GET /api/v1/audit/ringkasan` | `auditor` (`AUDITOR`) | HTTP `200`, `data.totalPengguna === 3` | HTTP `200`, `data.totalPengguna === 3` | **LULUS** |
| Tambah `VaultItem` lewat formulir `/dasbor` | `pengguna1` (`USER`) | Pesan `"Item berhasil ditambahkan."` dan heading `"GitLab E2E"` tampil | Pesan & heading `"GitLab E2E"` tampil | **LULUS** |

### C. Tangkapan Layar Laporan Playwright & Cakupan (Diisi Manual oleh Mahasiswa)

- `[ISI: Tangkapan layar laporan HTML Playwright (npx playwright show-report)]`
- `[ISI: Tangkapan layar laporan HTML cakupan v8 (coverage/index.html)]`

---

## 5. Cakupan Kode dan Audit Dependensi

### A. Ringkasan Cakupan Kode (`npm run test:cakupan`)

- **Total berkas & kasus uji Vitest:** **22 berkas uji lulus, 110/110 uji lulus** (7 berkas `unit` = 49 uji, 1 berkas `integrasi` = 3 uji, 14 berkas `api-lama` = 58 uji).
- **Cakupan v8 (`lib/**/*.ts` dan `app/**/actions.ts`):**
  - **Statements:** `78.11%`
  - **Branches:** `67.18%` (ambang minimal `60%` — **LULUS**)
  - **Functions:** `74.15%`
  - **Lines:** `78.36%` (ambang minimal `70%` — **LULUS**)

**Analisis baris yang belum tercakup:**
- `lib/account-storage.ts`, `lib/auth-demo.ts`, `lib/session.ts`, `lib/use-local-storage-value.ts`: modul utilitas penyimpanan browser/demo lama dari milestone awal yang sebagian besar berinteraksi dengan hook React `useSyncExternalStore` dan tidak menjadi jalur otorisasi server utama.
- `lib/dal.ts` (baris 23–49): cabang runtime `auth.api.getSession` di-mock pada unit test dan diuji secara nyata melalui alur Playwright E2E (yang tidak dihitung dalam cakupan v8 Vitest).
- `lib/layanan/users.ts`: fungsi cache `"use cache"` untuk daftar pengguna publik yang bergantung pada runtime Next.js Cache Components.
- `app/(auth)/actions.ts` (baris 66, 97) & `app/dasbor/actions.ts` (baris 47, 81): cabang *re-throw* galat non-APIError yang tidak terduga.

### B. Audit Dependensi (`npm audit --omit=dev --audit-level=high`)

1. **Sebelum perbaikan (`next@16.4.0`):** ditemukan **2 kerentanan** (1 moderate pada `semver`, 1 **critical** pada `next`).
2. **Tindak lanjut:** memperbarui `next` pada minor yang sama dari `16.4.0` ke **`16.5.3`** (tanpa kenaikan versi mayor dan tanpa `npm audit fix --force`).
3. **Sesudah perbaikan (`docs/bukti/audit-modul-12.txt`, exit code `0`):**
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

---

## 6. Kendala dan Penyelesaian

1. **Bentrok biner `dotenv` v18 dengan `dotenv-cli`:** Pemasangan paket `dotenv` (diperlukan oleh `playwright.config.ts`) menimpa biner CLI `dotenv` milik `dotenv-cli` sehingga skrip `dotenv -e .env.test -- ...` gagal. **Penyelesaian:** Mengganti pemanggilan di `package.json` (`db:uji`, `db:test`) menjadi `dotenv-cli -e .env.test -- ...`.
2. **Penjaga uji lama (Modul 9–10) hanya memeriksa `produk_test`:** Setelah `.env.test` diarahkan ke `produk_uji` sesuai Modul 12, empat berkas uji lama (`tests/data-uji.ts`, `tests/api/users.test.ts`, `tests/api/users-id.test.ts`, `tests/aksi/hapus-item.test.ts`) menolak berjalan. **Penyelesaian:** Memperluas penjaga pada ketiga berkas helper/uji lama agar menerima `produk_test` maupun `*_uji` sambil tetap menolak basis data pengembangan `veylora_db`.
3. **Kerentanan `critical` pada `next@16.4.0`:** Terdeteksi oleh `npm audit --omit=dev --audit-level=high`. **Penyelesaian:** Memperbarui `next` ke `16.5.3` sehingga audit bersih (`0 vulnerabilities`, exit code `0`).
4. **Penolakan Prisma Migrate terhadap agen AI:** Saat `npm run db:uji` dijalankan oleh agen AI, Prisma menolak `prisma migrate reset --force`. **Penyelesaian:** Mengikuti aturan keselamatan (tidak mengakali penjaga); mahasiswa menjalankan `npm run db:uji` langsung dari terminal lokal pada `produk_uji`.
5. **Koneksi terputus (`ECONNRESET`) saat mengunduh Chrome Headless Shell:** Terjadi sekali pada progres 90%, kemudian Playwright mengulang otomatis hingga selesai 100%.

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity (asisten pengkodean berbasis AI).
- **Perintah utama:** Melaksanakan konfigurasi Vitest & Playwright, pembuatan unit test, integration test DAL, E2E test (termasuk skenario akses tidak sah 401/403/404/200), audit dependensi, dan penyusunan dokumen teknis pada branch `praktikum-pemweb` menggunakan worktree terpisah.
- **Bagian yang dibantu AI:** Penyusunan konfigurasi (`vitest.config.mts`, `playwright.config.ts`, `.github/dependabot.yml`, `scripts/cek-db-uji.ts`), berkas fixture & seed (`tests/fixture.ts`, `prisma/seed-uji.ts`), berkas uji unit/integrasi/E2E, serta draf `docs/praktikum/modul-12.md`.
- **Cara verifikasi:** Menjalankan langsung `npm run test:unit`, `npm run test:integrasi`, dua eksperimen uji merah (memastikan uji gagal saat kontrol keamanan dilepas dan kembali hijau saat dipulihkan), `npm run test:cakupan`, `npm run db:uji` (dijalankan langsung oleh mahasiswa), `npx playwright test`, `npx tsc --noEmit`, `npm run lint`, serta `npm audit --omit=dev --audit-level=high`.
