# Veylora — Personal Security Assistant (`v0.3`)

**Veylora** adalah aplikasi web asisten keamanan digital pribadi berbasis **Next.js 16 (App Router)**, **Prisma 7**, **PostgreSQL**, **Zod v4**, dan **Better Auth 1.7.30**.

---

## Perkembangan Fitur Milestone 3 (`v0.3`)

- **RESTful API v1 (`/api/v1`) dengan Standar Error RFC 9457 (`application/problem+json`)**:
  - `GET / POST /api/v1/users`, `GET / PATCH / DELETE /api/v1/users/[id]`, `GET /api/v1/users/[id]/settings`
  - `GET /api/v1/items?q=...` (pencarian aman terparameterisasi A05, `take: 50`, Zod `max(50)`)
  - `PATCH / DELETE /api/v1/items/[id]` (kepemilikan ketat *strict ownership* A01 + `z.strictObject`)
  - `POST /api/v1/check-url` (verifikasi keamanan URL & DNS/DNSSEC *live* melalui Cloudflare DoH + proteksi SSRF)
  - `GET /api/v1/audit/ringkasan` (ringkasan statistik agregat sistem khusus peran `AUDITOR`)
  - `GET /api/v1/cuaca` (integrasi Open-Meteo dengan `Cache-Control: no-store`)
- **Integrasi Layanan Eksternal Relevan**:
  - **Cloudflare DNS-over-HTTPS (`lib/eksternal/reputasi-url.ts`)** terhubung ke halaman `/check-url` dengan indikator *loading*, tampilan status DNS & DNSSEC, timeout 3 detik, dan *graceful fallback* ke pemeriksaan lokal saat layanan gagal.
  - **Open-Meteo (`lib/eksternal/cuaca.ts`)** terhubung ke `components/KartuCuaca.tsx` di dalam `<Suspense>`.
- **Autentikasi, RBAC 2 Peran, dan Kontrol Kepemilikan (IDOR Prevention)**:
  - **`better-auth` `1.7.30`** dengan sesi *stateful* PostgreSQL, `scrypt` hashing, batas panjang kata sandi **8–128 karakter (NIST SP 800-63B)**, `rateLimit`, dan `nextCookies()`.
  - **RBAC 2 Peran (`USER` & `AUDITOR`)**: `role` dikelola penuh di server (`input: false`). Peran `AUDITOR` dapat mengakses `/api/v1/audit/ringkasan` dan `/users`, tetapi **tetap tidak dapat** mengakses/mengubah `VaultItem` milik pengguna lain.
  - **Logging Keamanan Terstruktur**: `lib/log-keamanan.ts` (`catatKejadian`) tanpa kebocoran kata sandi, hash, maupun token.
- **Dokumentasi Kontrak & Keamanan**:
  - Spesifikasi OpenAPI 3.1: `docs/api/openapi.yaml` (tervalidasi `@redocly/cli lint`).
  - Dokumentasi Keamanan & OWASP Top 10:2025: `docs/keamanan.md`.
  - Keamanan Jaringan, Data, Backup & Respons Insiden (`sec-0.3`): `docs/keamanan/sec-0.3-jaringan-dan-data.md`, `docs/keamanan/sec-0.3-deteksi-dan-respons.md`, `infra/`, `scripts/uji-backup-restore.ps1`, dan `scripts/demo-deteksi-insiden.ts`.
  - **Kriptografi Kunci Publik & Manajemen Kunci (`kripto-v0.3`)**: Ed25519 (RFC 8032) di `lib/kripto/`, endpoint `/api/v1/kripto/*` (`kunci-publik`, `tanda-tangan`, `verifikasi`, `rotasi`), rancangan & diagram alur di `docs/kriptografi/rancangan-kunci-publik.md`, perbandingan alternatif & benchmark di `KEPUTUSAN.md`, serta `AI_LOG.md`.

---

## Arsitektur Aplikasi (Server vs Client Components)

- **Server Components & Lapis Server (`server-only`)**:
  - `app/layout.tsx`, `app/dasbor/page.tsx`, `app/(app)/users/page.tsx`, `components/KartuCuaca.tsx`.
  - Lapis data & keamanan: `lib/dal.ts`, `lib/layanan/item.ts`, `lib/layanan/users.ts`, `lib/eksternal/reputasi-url.ts`, `lib/eksternal/cuaca.ts`, `lib/log-keamanan.ts`.
- **Client Components**:
  - `app/(app)/page.tsx`, `app/(app)/vault/page.tsx`, `app/(app)/check-url/page.tsx`, `app/(app)/history/page.tsx`, `app/(app)/settings/page.tsx`, `components/AppShell.tsx`, `app/(auth)/masuk/formmasuk.tsx`, `app/(auth)/daftar/formdaftar.tsx`, `app/error.tsx`.

---

## Konfigurasi Environment Variables

Salin `.env.example` menjadi `.env` / `.env.local` (jangan pernah meng-commit nilai rahasia ke Git):

```env
DATABASE_URL=
CUACA_API_URL=
CUACA_API_KEY=
URL_CHECK_API_URL=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=
```

Untuk pengujian otomatis terpisah, siapkan `.env.test` yang mengarah ke basis data uji `produk_test`.

---

## Cara Menjalankan & Menguji

```powershell
# 1. Instal dependensi & generate Prisma Client
npm install
npx prisma generate

# 2. Jalankan migrasi pada basis data uji
npm run db:test

# 3. Jalankan aplikasi (development)
npm run dev

# 4. Jalankan pemeriksaan tipe, lint, OpenAPI, dan seluruh pengujian Vitest
npx tsc --noEmit
npm run lint
npx @redocly/cli lint docs/api/openapi.yaml
npm run test:run
```
