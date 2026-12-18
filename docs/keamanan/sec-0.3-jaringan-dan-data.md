# Tugas 3 Bagian A — Keamanan Jaringan & Data (`sec-0.3`)

**Nama/NIM:** Intan Rhevita Arselina Suryana / 105224009  
**Repositori:** `105224009_Veylora`  
**Rilis Dasar:** `v0.3` (`praktikum-pemweb`) → **`sec-0.3`**

---

## 1. Firewall, Segmentasi Jaringan, TLS 1.2/1.3, dan Kebersihan Secrets

### a. Segmentasi Jaringan & Least-Exposure
Arsitektur jaringan Veylora disegmentasi melalui `infra/docker-compose.security.yml`:
- **`public_net`**: hanya diikuti oleh reverse proxy `veylora-nginx` yang membuka port `80` (redirect 301) dan `443` (HTTPS).
- **`internal_net` (`internal: true`)**: memuat layanan `veylora-app` (Next.js port `3000`) dan `veylora-db` (PostgreSQL port `5432`) dengan `expose` internal saja — **tanpa `ports:` ke host**, sehingga tidak dapat diakses langsung dari jaringan luar.

### b. Aturan Firewall
- **Linux (UFW)**: `infra/firewall/firewall-rules.sh` menerapkan `default deny incoming`, hanya mengizinkan `80/tcp` dan `443/tcp`, serta menolak eksplisit `3000/tcp` dan `5432/tcp`.
- **Windows Host**: `infra/firewall/windows-firewall.ps1` memblokir koneksi masuk eksternal ke TCP `3000` dan `5432`.

### c. Hardening TLS (`infra/nginx/default.conf`)
- Protokol dibatasi **hanya `TLSv1.2` dan `TLSv1.3`** (`ssl_protocols TLSv1.2 TLSv1.3;`) — protokol usang (SSLv3, TLS 1.0, TLS 1.1) dinonaktifkan sepenuhnya.
- Menggunakan *modern AEAD cipher suite* (`ECDHE-*-GCM-SHA256/384`, `CHACHA20-POLY1305`), `ssl_session_tickets off`, pengalihan paksa HTTP→HTTPS (`301`), serta header keamanan (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `server_tokens off`).

### d. Audit Secrets (`gitleaks`) & Verifikasi Port (`nmap`)
- **Audit Secrets** (`docs/bukti/sec-0.3-gitleaks.txt`):
  - Pemeriksaan riwayat penuh Git (`git log --all`) mengonfirmasi **0 berkas `.env*` rahasia** dan **0 kunci privat (`BEGIN PRIVATE KEY`)** pada seluruh riwayat commit.
  - `.gitignore` mengabaikan `.env*` dan `.lab/` (hanya `.env.example` tanpa nilai rahasia yang di-commit).
  - Perintah `gitleaks` siap demo:
    ```powershell
    docker run --rm -v "${PWD}:/repo" zricethezav/gitleaks:latest detect --source=/repo --log-opts="--all" --verbose
    ```
- **Audit Port Lokal & Panduan `nmap`** (`docs/bukti/sec-0.3-nmap-dan-port.txt`):
  - Pemeriksaan awal host lokal menunjukkan port `3000` tertutup (tidak ada listener eksternal), sedangkan installer bawaan PostgreSQL 18 membuka `0.0.0.0:5432` — dimitigasi dengan segmentasi `internal: true` dan blokir firewall pada port `3000` & `5432`.
  - Perintah verifikasi `nmap` saat demonstrasi:
    ```powershell
    nmap -Pn -p 80,443,3000,5432 <IP_TARGET_ATAU_LOCALHOST>
    nmap --script ssl-enum-ciphers -p 443 <IP_TARGET_ATAU_LOCALHOST>
    ```

---

## 2. Klasifikasi Data, Kontrol Perlindungan, Backup, dan Uji Pemulihan

### a. Klasifikasi Data Veylora

| Kelas Data | Contoh Data di Veylora | Lokasi Penyimpanan | Kontrol Perlindungan | Kebijakan Backup |
| --- | --- | --- | --- | --- |
| **Publik** | Status cuaca kampus (Open-Meteo), dokumentasi OpenAPI (`openapi.yaml`), aset statis UI | Memori/Cache CDN & repositori Git | Validasi skema Zod, tanpa informasi internal sensitif | Tidak perlu backup khusus (terkelola di Git) |
| **Internal** | Statistik agregat audit (`GET /api/v1/audit/ringkasan`), metadata log keamanan (`waktu`, `jenis`, `rute`, `userId`), preferensi notifikasi (`UserSettings`) | PostgreSQL (`veylora_db`) & log JSONL `.lab/security-events.jsonl` | RBAC peran `AUDITOR`, *strict select* Prisma, timestamp ISO-8601 UTC | Backup harian otomatis bersama PostgreSQL |
| **Rahasia / Sensitif** | `User.passwordHash`, `Account.password` (`scrypt`), token sesi (`Session.token`), `VaultItem` pribadi (`pemilikId`), kredensial `.env` (`BETTER_AUTH_SECRET`, `DATABASE_URL`) | PostgreSQL (`internal_net`) & `.env` lokal terabaikan Git | Hashing `scrypt`/`bcryptjs` (NIST SP 800-63B 8–128 karakter), cookie `HttpOnly` + `SameSite=Lax`, isolasi kepemilikan ketat `pemilikId: p.id` (`404`), transmisi wajib TLS 1.2/1.3, dilarang masuk log | Backup harian terenkripsi di penyimpanan terpisah; diuji restore berkala |

### b. Hasil Uji Backup & Pemulihan Nyata (`scripts/uji-backup-restore.ps1`)
Pengujian pemulihan nyata dijalankan terhadap basis data uji terpisah **`produk_test`** (PostgreSQL 18) menggunakan `pg_dump` dan `psql`, dengan bukti tersimpan di `docs/bukti/sec-0.3-backup-restore.txt`:

| Parameter Uji | Hasil Aktual |
| --- | --- |
| Waktu Uji (UTC) | `2026-12-18T05:29:42Z` |
| Target Database | `produk_test` (PostgreSQL 18) |
| Jumlah tabel publik sebelum / sesudah | `7` / `7` (**100% cocok**) |
| Jumlah baris tabel `User` sebelum / sesudah | `1` / `1` (**100% cocok**) |
| Ukuran berkas backup (`.sql`) | `12.022 byte` |
| Durasi Backup (`pg_dump`) | **`585 ms` (`0,586 detik`)** |
| Durasi Pemulihan / Restore (`psql`) | **`336 ms` (`0,336 detik`)** |
| Status Integritas | **LULUS (100% cocok)** |

---

## 3. Analisis Hasil Uji Terhadap Risiko Prioritas (Sebelum vs Sesudah)

| No | Risiko Prioritas | Kondisi Sebelum (`v0.2` / Awal) | Kondisi Sesudah (`sec-0.3`) | Status Risiko | Alasan Teknis |
| --- | --- | --- | --- | --- | --- |
| 1 | **Eksposur layanan internal (`3000`, `5432`) ke jaringan luar** | PostgreSQL lokal listen di `0.0.0.0:5432`; tidak ada segmentasi jaringan atau aturan firewall. | Segmentasi `internal_net` (`internal: true`) di Docker + blokir eksplisit `3000/tcp` & `5432/tcp` pada skrip UFW & Windows Firewall. | **TURUN SIGNIFIKAN** | Permukaan serangan database & app server tertutup dari jaringan publik; hanya port `443` (Nginx) yang dapat dijangkau. |
| 2 | **Penyadapan trafik & downgrade protokol TLS** | Aplikasi diakses via HTTP lokal tanpa reverse proxy TLS maupun header HSTS. | Nginx reverse proxy menerapkan `TLSv1.2 TLSv1.3` only, redirect HTTP→HTTPS, AEAD ciphers, dan header HSTS + `X-Frame-Options: DENY`. | **TURUN SIGNIFIKAN** (Residual: sertifikat CA produksi) | Protokol lemah (SSLv3/TLS 1.0/1.1) ditolak; risiko tersisa hanya kebutuhan sertifikat CA tepercaya (Let's Encrypt) saat deploy domain produksi. |
| 3 | **Kebocoran secrets & kredensial di Git** | Risiko tidak sengaja meng-commit `.env` atau berkas cookie uji `.lab/`. | `.env*` dan `.lab/` diblokir `.gitignore`; audit riwayat penuh Git menemukan `0` berkas `.env` dan `0` private key; siap diverifikasi `gitleaks`. | **TURUN** (Residual: rotasi berkala) | Pencegahan statis & audit riwayat bersih, namun rotasi `BETTER_AUTH_SECRET` berkala tetap diperlukan di operasional produksi. |
| 4 | **Kehilangan/korupsi data tanpa kesiapan pemulihan** | Belum ada skrip backup otomatis maupun bukti bahwa file backup dapat di-restore. | Skrip `uji-backup-restore.ps1` teruji nyata (`pg_dump` `585 ms`, `psql` restore `336 ms`, integritas 100%). | **TURUN** (Residual: backup offsite & enkripsi arsip) | Kemampuan restore sudah terbukti terukur jauh di bawah RTO 15 menit; risiko residual adalah penyimpanan backup masih lokal (belum offsite terenkripsi). |
| 5 | **IDOR, eskalasi peran, SQLi, dan SSRF** | Akses lintas pengguna, peran tunggal tanpa RBAC, dan potensi SSRF pada fitur Cek URL. | RBAC 2 peran (`USER`/`AUDITOR`), kunci `pemilikId: p.id` (`404`), Prisma parameterized query, SSRF host guard (`422`), dan 48/48 uji Vitest lulus. | **TURUN** (Residual: enkripsi Vault sisi klien) | Kontrol server-side terverifikasi otomatis; risiko residual tersisa adalah enkripsi end-to-end `localStorage` Vault yang direncanakan untuk Final Project (integrasi Kriptografi). |
