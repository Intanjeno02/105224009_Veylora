# Tugas 3 Bagian B — Deteksi dan Respons Insiden (`sec-0.3`)

**Nama/NIM:** Intan Rhevita Arselina Suryana / 105224009  
**Repositori:** `105224009_Veylora`  
**Rilis:** `sec-0.3`

---

## 1. Security Logging Terpusat dan Aturan Deteksi

### a. Arsitektur Logging Terpusat & Sinkronisasi Waktu
- Implementasi pada `lib/log-keamanan.ts` (`catatKejadian`) menghasilkan entri JSON terstruktur dengan stempel waktu **ISO-8601 UTC (`new Date().toISOString()`)** yang mengacu pada jam sistem tersinkron NTP (`w32tm` / `chronyd`).
- Saat variabel lingkungan `SECURITY_LOG_FILE` diatur (misalnya `.lab/security-events.jsonl`), seluruh kejadian ditulis ke satu berkas log terpusat (format JSONL) sehingga mudah dikorelasikan oleh mesin deteksi maupun SIEM.
- **Kepatuhan Privasi Log**: hanya mencatat `waktu`, `jenis`, `userId`, `itemId`, `rute`, `sumberIp`, `kodeStatus`, dan `alasan`. **Tidak pernah** mencatat kata sandi, `passwordHash`, `encryptedPassword`, token sesi, maupun cookie.

### b. Tiga Aturan Deteksi (`lib/deteksi-insiden.ts`) & Cara Memicu Ulang Saat Demonstrasi

| Rule ID | Nama Aturan | Jenis Log Dipantau | Ambang Awal | Ambang Sesudah Tuning | Severity |
| --- | --- | --- | --- | --- | --- |
| **`RULE-01`** | Deteksi Brute-Force / Credential Stuffing | `autentikasi_gagal` per `sumberIp` | ≥ 2 dalam 60 dtk | **≥ 5 dalam 60 dtk** | `HIGH` |
| **`RULE-02`** | Deteksi Probing IDOR / Eskalasi Peran RBAC | `akses_ditolak` per `userId` | ≥ 3 dalam 60 dtk | **≥ 3 dalam 60 dtk** | `HIGH` |
| **`RULE-03`** | Deteksi Probing SQL Injection / SSRF | `input_tidak_valid` per `sumberIp` | ≥ 2 dalam 60 dtk | **≥ 2 dalam 60 dtk** | `CRITICAL` |

**Perintah pemicuan ulang 3 skenario saat demonstrasi:**
```powershell
npx tsx scripts/demo-deteksi-insiden.ts
```
Skrip ini menulis 15 entri log sintetis ke `.lab/security-events.jsonl`, mengevaluasi ketiga aturan sebelum & sesudah *tuning*, dan menyimpan hasil lengkapnya ke `docs/bukti/sec-0.3-deteksi-alert.txt`.

---

## 2. Analisis Peringatan (True Positive vs False Positive) dan Tuning

Berdasarkan bukti log aktual pada `docs/bukti/sec-0.3-deteksi-alert.txt` (15 entri log UTC):

| No | Rule ID | Aktor / Sumber | Bukti Log Aktual | Klasifikasi | Alasan |
| --- | --- | --- | --- | --- | --- |
| 1 | `RULE-01` | `198.51.100.42` | 6× `autentikasi_gagal` (`401`) pada `POST /masuk` dalam 25 detik | **True Positive (TP)** | Pola percobaan cepat berulang khas *brute-force*. |
| 2 | `RULE-01` | `198.51.100.10` (`u-ani-demo`) | 2× `autentikasi_gagal` (`401`) pada `POST /masuk` dalam 20 detik | **False Positive (FP)** | Perilaku normal pengguna sah yang salah ketik kata sandi 2 kali. |
| 3 | `RULE-02` | `u-budi-demo` (`198.51.100.77`) | 2× `404` IDOR (`PATCH`/`DELETE /api/v1/items/[id]`) + 2× `403` RBAC (`GET /api/v1/audit/ringkasan`) dalam 15 detik | **True Positive (TP)** | Upaya aktif mengakses item milik pengguna lain dan mengeskalasi peran ke `AUDITOR`. |
| 4 | `RULE-03` | `203.0.113.88` (`u-prober-demo`) | 2× `422` SSRF (`127.0.0.1`, `169.254.169.254`) + 1× `422` *mass assignment* `role/pemilikId` dalam 10 detik | **True Positive (TP)** | Pola probing kerentanan terarah terhadap endpoint API. |

### Hasil Tuning Aturan Deteksi
- **Perubahan**: Menaikkan `ambangBruteForce` pada `RULE-01` dari **`2`** menjadi **`5`** kegagalan dalam jendela 60 detik (selaras dengan *rate limit* Better Auth `max: 10 / 60s`).
- **Dampak terukur**:
  - Sebelum tuning: `4` alert (`3 TP`, `1 FP` — tingkat *false positive* **25%**).
  - Sesudah tuning: `3` alert (`3 TP`, `0 FP` — tingkat *false positive* **0%**), terverifikasi otomatis melalui `tests/keamanan/deteksi-insiden.test.ts`.

---

## 3. Playbook Incident Response (IR)

### a. Peran dan Tanggung Jawab
| Peran | Penanggung Jawab | Tugas Utama |
| --- | --- | --- |
| **Incident Commander (IC)** | Pemilik Produk / Developer Utama | Mengambil keputusan eskalasi, menyatakan status insiden aktif/selesai, memimpin evaluasi pascainsiden. |
| **Security Analyst (`AUDITOR`)** | Analis Keamanan | Memantau `.lab/security-events.jsonl`, memilah TP/FP, mengumpulkan bukti forensik log. |
| **System & DB Engineer** | Pengelola Infrastruktur | Menjalankan *containment* (blokir IP/cabut sesi), eksekusi backup/restore PostgreSQL, verifikasi integritas. |
| **Communications Lead** | Pengelola Layanan | Menyampaikan notifikasi kepada pengguna terdampak bila ada potensi kompromi akun. |

### b. Decision Points (Titik Keputusan)
1. **DP-1 (Triase Awal — < 5 menit)**: Apakah peringatan merupakan *True Positive* berdasarkan bukti log (`>= 5` gagal login / pola IDOR / SSRF)?
   - *Tidak (FP)* → tutup tiket, catat kebutuhan *tuning* aturan.
   - *Ya (TP)* → tetapkan tingkat keparahan (`HIGH`/`CRITICAL`) dan aktifkan *Containment*.
2. **DP-2 (Eskalasi Kompromi Data)**: Apakah terdapat indikasi kebocoran kredensial, bypass otorisasi, atau kerusakan/modifikasi data di PostgreSQL?
   - *Tidak (serangan diblokir oleh kontrol)* → lakukan *containment* akun/IP, perkuat aturan, lanjut pemantauan.
   - *Ya* → isolasi layanan, cabut seluruh sesi aktif, putar `BETTER_AUTH_SECRET`, dan jalankan prosedur *Recovery* dari backup bersih.
3. **DP-3 (Verifikasi Kembali ke Operasi)**: Apakah seluruh uji keamanan (`npx vitest run`) dan integritas data pasca-restore lulus 100%?
   - *Ya* → buka kembali akses layanan dan jadwalkan *post-incident review*.

### c. Langkah Containment & Recovery
- **Containment**:
  1. Blokir IP penyerang pada reverse proxy (`nginx`) / firewall (`ufw insert 1 deny from <IP>`).
  2. Cabut sesi akun mencurigakan dengan menghapus baris terkait pada tabel `"Session"` di PostgreSQL.
  3. Bila terjadi kompromi kunci sesi, rotasi `BETTER_AUTH_SECRET` di environment server dan restart layanan.
- **Recovery**:
  1. Jalankan pemulihan basis data dari berkas backup terverifikasi terakhir (`scripts/uji-backup-restore.ps1` / `psql`).
  2. Verifikasi jumlah tabel, jumlah baris, dan jalankan `npx vitest run` untuk memastikan seluruh kontrol keamanan aktif.

### d. Target RTO dan RPO
- **RTO (Recovery Time Objective)**: **≤ 15 menit** sejak insiden kompromi/kerusakan data dikonfirmasi hingga layanan pulih dan terverifikasi.
- **RPO (Recovery Point Objective)**: **≤ 24 jam** (berbasis jadwal backup harian PostgreSQL `pg_dump` yang terverifikasi).

---

## 4. Simulasi Insiden Lengkap & Evaluasi Pascainsiden

### a. Kronologi Simulasi Insiden (`INC-2026-001` — Probing IDOR/RBAC + Pemulihan Database Uji)

| Tahap | Waktu (Relatif) | Aktivitas Aktual | Bukti |
| --- | --- | --- | --- |
| **1. Deteksi** | `T+00:00` | Menjalankan `npx tsx scripts/demo-deteksi-insiden.ts` → mesin deteksi memicu `RULE-02` (`u-budi-demo`, 4× `403`/`404`) dan `RULE-03` (`203.0.113.88`, 3× SSRF/strictObject `422`). | `docs/bukti/sec-0.3-deteksi-alert.txt` |
| **2. Triase (DP-1)** | `T+00:30` | Analis memeriksa log JSONL UTC, mengonfirmasi 3 alert adalah **True Positive** (bukan pengguna normal) dan menetapkan severity `CRITICAL`. | Log `.lab/security-events.jsonl` |
| **3. Containment (DP-2)** | `T+01:00` | Memastikan seluruh percobaan IDOR/RBAC/SSRF telah ditolak di sisi server (`403`/`404`/`422`), mensimulasikan pencabutan sesi akun pelaku, dan menyiapkan blokir IP di firewall. | `tests/api/item-idor.test.ts`, `tests/api/audit-rbac.test.ts` |
| **4. Recovery** | `T+01:30` | Menjalankan pemulihan penuh basis data uji `produk_test` melalui `scripts/uji-backup-restore.ps1` (`pg_dump` `585 ms`, `psql` restore **`336 ms`**). | `docs/bukti/sec-0.3-backup-restore.txt` |
| **5. Verifikasi (DP-3)** | `T+02:00` | Verifikasi integritas 7 tabel (`100% cocok`) dan menjalankan seluruh suite Vitest (**12 file uji, 48/48 tests passed**). | Keluaran `npx vitest run` |

### b. Evaluasi Ketercapaian Target RTO dan RPO

| Metrik | Target Playbook | Hasil Aktual Simulasi | Status |
| --- | --- | --- | --- |
| **RTO** | ≤ 15 menit (900 detik) | Total simulasi ~2 menit (waktu restore DB aktual **`0,336 detik`**) | **TERCAPAI** |
| **RPO** | ≤ 24 jam | `0` baris hilang pada uji restore backup terbaru | **TERCAPAI** |

### c. Perbaikan Konkret Pascainsiden (*Action Items*)
1. **Otomasi pengiriman alert real-time**: Integrasikan `evaluasiAturanDeteksi()` dengan *webhook* notifikasi (mis. Discord/Slack/email internal) agar deteksi tidak hanya bergantung pada pemindaian berkala.
2. **Enkripsi & backup offsite**: Tambahkan enkripsi `gpg`/`age` pada arsip `.sql` hasil `pg_dump` dan replikasi otomatis ke penyimpanan *offsite* untuk menurunkan RPO menuju ≤ 1 jam.
3. **Pemblokiran IP otomatis (Fail2Ban / Nginx `limit_req`)**: Terapkan pembatasan laju di lapisan reverse proxy Nginx selain `rateLimit` aplikasi agar serangan *brute-force* tertahan sebelum menyentuh Node.js.
4. **Enkripsi Vault sisi klien (integrasi Kriptografi)**: Implementasikan enkripsi AES-GCM berbasis *master passphrase* untuk data akun di `/vault` pada Final Project.
