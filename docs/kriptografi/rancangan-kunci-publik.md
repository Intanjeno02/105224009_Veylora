# Rancangan Integrasi Kriptografi Kunci Publik & Manajemen Kunci (`kripto-v0.3`)

**Nama/NIM:** Intan Rhevita Arselina Suryana / 105224009  
**Repositori:** `105224009_Veylora`  
**Alur Utama Terintegrasi:** Penandatanganan & Verifikasi Integritas Ekspor Brankas / Laporan Keamanan Veylora (**Ed25519 — RFC 8032**)

---

## 1. Perumusan Fitur Berbasis Kebutuhan Pengguna (Bagian B1)

### a. Masalah & Pengguna
- **Pengguna**:
  1. **`USER` (Pengguna Standar)**: menyimpan akun di brankas Veylora dan mengekspor ringkasan/cadangan keamanan untuk dipulihkan atau diverifikasi di kemudian hari.
  2. **`AUDITOR` (Pengawas Sistem)**: memantau keamanan sistem, melakukan rotasi kunci terjadwal, dan menangani insiden kompromi kunci darurat.
  3. **Verifikator (Klien / Sistem Pemulihan)**: memeriksa apakah berkas ekspor atau laporan keamanan benar-benar berasal dari Veylora dan belum dimodifikasi pihak ketiga.
- **Masalah Nyata**: Sebelum `kripto-v0.3`, ekspor JSON brankas/laporan keamanan tidak memiliki jaminan integritas dan keaslian (*authenticity*) berbasis kriptografi asimetris. Jika berkas ekspor diubah diam-diam di penyimpanan lokal/transit (mis. mengubah status keamanan atau jumlah akun), aplikasi tidak mampu mendeteksinya.

### b. Model Ancaman
1. **Manipulasi Data (*Tampering*)**: penyerang mengubah isi `payload` atau `signatureBase64` pada berkas ekspor/laporan.
2. **Pemalsuan Kunci Publik (*Key Substitution / MITM*)**: penyerang menukar kunci publik resmi dengan kunci publik miliknya sendiri agar tanda tangan palsu lolos verifikasi.
3. **Kompromi Kunci Privat Server**: kunci privat penandatangan dicuri atau diduga bocor, sehingga tanda tangan yang dibuat oleh kunci tersebut tidak boleh lagi dipercaya.
4. **Eskalasi Pengelolaan Kunci**: pengguna biasa (`USER`) mencoba memicu rotasi atau pencabutan kunci secara tidak sah.

### c. Paduan Mekanisme Kriptografi
- **Kerahasiaan sisi klien (`kripto-v0.2`)**: PBKDF2-SHA256 (`600.000` iterasi) + AES-256-GCM pada `lib/vault-crypto.ts`.
- **Integritas & Keaslian asimetris (`kripto-v0.3`)**: Tanda tangan digital **Ed25519 (RFC 8032)** menggunakan `node:crypto` resmi (`lib/kripto/tanda-tangan.ts`) dengan serialisasi JSON kanonik deterministik (`kanonisasiJson`).
- **Keaslian Kunci Publik**: Setiap kunci publik Ed25519 memiliki sidik jari deterministik **`sha256:<hex>`** atas encoding SPKI DER (`hitungSidikJariPublik`) yang didistribusikan melalui registri resmi `GET /api/v1/kripto/kunci-publik`.
- **Pengelolaan Siklus Hidup & Kompromi**: `lib/kripto/manajemen-kunci.ts` + `POST /api/v1/kripto/rotasi` (khusus peran `AUDITOR`, *fail-closed* pada kunci `REVOKED`).

### d. Asumsi dan Batas Keamanan Eksplisit
- **Asumsi**: Lingkungan eksekusi server Node.js terisolasi di jaringan internal (`internal_net` pada `sec-0.3`) dan transmisi ke klien dilindungi TLS 1.2/1.3.
- **Batas Keamanan**:
  1. Tanda tangan Ed25519 menjamin **integritas dan autentisitas**, bukan kerahasiaan isi *payload* (kerahasiaan kredensial tetap ditangani oleh enkripsi simetris AES-256-GCM dan tidak menyertakan kata sandi plaintext pada *payload*).
  2. Registri kunci pada tahap prototipe ini tersimpan di memori server (`Map`); untuk produksi skala multi-instance perlu dipindahkan ke HSM / KMS (AWS KMS / HashiCorp Vault).

---

## 2. Peran Kunci, Diagram Alur Data, dan Keaslian Kunci Publik (Bagian A2)

### a. Tabel Peran Kunci

| Jenis Kunci | Algoritma / Parameter | Pembuat | Pemegang | Tujuan | Tempat Penyimpanan | Status Siklus Hidup |
| --- | --- | --- | --- | --- | --- | --- |
| **Kunci Privat Penandatangan (`privateKey`)** | Ed25519 (RFC 8032, 32-byte seed) | Server (`generateKeyPairSync("ed25519")`) | Hanya Server (`lib/kripto/manajemen-kunci.ts`) | Menandatangani *canonical payload* ekspor/laporan keamanan | Memori proses server (`server-only`); **tidak pernah** diekspor ke API, log, atau Git | `ACTIVE` → `ROTATED` / `REVOKED` |
| **Kunci Publik Verifikasi (`publicKeyPem`)** | Ed25519 SPKI PEM (44-byte DER) | Server (pasangan kunci privat) | Server & Klien/Verifikator | Memverifikasi tanda tangan dokumen secara *fail-closed* | Registri kunci publik (`GET /api/v1/kripto/kunci-publik`) | `ACTIVE` / `ROTATED` (valid verifikasi), `REVOKED` (ditolak) |
| **Sidik Jari Kunci Publik (`fingerprintSha256`)** | SHA-256 atas SPKI DER (`sha256:<64-hex>`) | Server (`hitungSidikJariPublik`) | Server, Dokumen, & Verifikator | Memastikan keaslian kunci publik (*key pinning*) terhadap serangan substitusi kunci | Metadata registri & header dokumen bertanda tangan | Tetap melekat pada `keyId` |
| **Kunci Enkripsi Brankas (`AES-256-GCM`)** | PBKDF2-SHA256 (`600.000` iter) → AES-256-GCM | Klien (`lib/vault-crypto.ts`) | Hanya Browser Pengguna (ephemeral) | Mengenkripsi data brankas lokal sisi klien | Hanya memori sesi browser (tidak disimpan permanen) | Dibentuk ulang dari *master password* |

### b. Diagram Alur Data Kriptografi & Distribusi Kunci Publik

```mermaid
flowchart LR
  U["Pengguna Terautentikasi (USER)"] -->|"1. POST /api/v1/kripto/tanda-tangan (payload)"| S["API Server + DAL (ambilSesi)"]
  S -->|"2. Kanonisasi JSON + Sign Ed25519"| KM["Manajemen Kunci (ACTIVE privateKey)"]
  KM -->|"3. DokumenBertandaTangan (keyId, fingerprintSha256, signature)"| U

  V["Verifikator / Klien"] -->|"4. GET /api/v1/kripto/kunci-publik"| REG["Registri Kunci Publik + SHA-256 Fingerprint"]
  V -->|"5. POST /api/v1/kripto/verifikasi (dokumen, publicKeyPem?)"| VER["Verifikator Fail-Closed (lib/kripto/tanda-tangan.ts)"]
  REG -.->|"Cek status (ACTIVE/ROTATED vs REVOKED) & cocokkan SHA-256"| VER
  VER -->|"Valid -> 200 OK"| OK["Dokumen Asli & Utuh"]
  VER -->|"Tampered / Wrong Key / REVOKED -> 422 Problem Details"| FAIL["Ditolak Fail-Closed"]

  A["Pengawas Sistem (AUDITOR)"] -->|"6. POST /api/v1/kripto/rotasi (ROTASI_NORMAL / CABUT_KOMPROMI)"| KM
```

### c. Cara Memastikan Keaslian Kunci Publik
1. Setiap kunci publik Ed25519 dihitung sidik jari SHA-256-nya dari representasi biner SPKI DER (`sha256:<64 hex>`).
2. Verifikator memperoleh kunci publik resmi dan sidik jarinya melalui kanal TLS (`GET /api/v1/kripto/kunci-publik`).
3. Saat `verifikasiDokumen()` dijalankan, server memeriksa: (a) `keyId` terdaftar di registri tepercaya, (b) status kunci **bukan `REVOKED`**, (c) `fingerprintSha256` pada dokumen cocok dengan registri, dan (d) jika pemanggil menyertakan `publicKeyPem` eksternal, sidik jari SHA-256 dari kunci tersebut **wajib cocok** dengan registri (`SIDIK_JARI_TIDAK_COCOK` bila disubstitusi).

---

## 3. Siklus Hidup Kunci & Penanganan Kompromi (Bagian B3)

1. **Pembangkitan**: `generateKeyPairSync("ed25519")` menghasilkan pasangan kunci standar RFC 8032 dengan `keyId` unik (`veylora-ed25519-<uuid8>`).
2. **Penyimpanan Aman**: Kunci privat hanya berada pada objek `KeyObject` dalam modul `server-only` (`lib/kripto/manajemen-kunci.ts`), tidak pernah masuk respons API, berkas log, maupun repositori Git.
3. **Rotasi Normal (`ROTASI_NORMAL`, khusus `AUDITOR`)**: Mengubah kunci aktif menjadi `ROTATED` dan membangkitkan kunci `ACTIVE` baru. Dokumen historis sebelum rotasi tetap valid diverifikasi, sementara dokumen baru menggunakan kunci baru.
4. **Penanganan Kompromi Darurat (`CABUT_KOMPROMI`, khusus `AUDITOR`)**: Mengubah status kunci target menjadi **`REVOKED`** secara permanen, mencatat `revokedAt`, `revokedReason`, dan log terstruktur `catatKejadian`, langsung membangkitkan kunci pengganti baru, serta **menolak secara *fail-closed* (`422 KUNCI_DICABUT_KOMPROMI`)** seluruh dokumen yang pernah ditandatangani oleh kunci yang dikompromikan.

---

## 4. Ringkasan Skenario Uji Otomatis (Bagian A3 & B4)

### a. Skenario Uji Alur Utama (`tests/kripto/alur-utama-kunci-publik.test.ts` — 6 Skenario)

| ID | Jenis | Skenario Uji | Hasil Diharapkan | Status |
| --- | --- | --- | --- | --- |
| **S1** | Positif | Penandatanganan (`POST /api/v1/kripto/tanda-tangan`) lalu verifikasi (`POST /api/v1/kripto/verifikasi`) | `200 OK`, `valid: true`, `fingerprintSha256` valid | **PASS** |
| **S2** | Positif | Pengambilan registri `GET /api/v1/kripto/kunci-publik` | `200 OK`, PEM publik & SHA-256 ada, **tanpa** kunci privat | **PASS** |
| **S3** | Positif | Urutan properti JSON pada `payload` diubah (uji kanonisasi deterministik) | `200 OK`, tetap valid | **PASS** |
| **S4** | **Negatif** | Modifikasi 1 nilai pada `payload` (`totalAkun: 3` → `99`) | `422` (`application/problem+json`, `TANDA_TANGAN_TIDAK_VALID`) | **PASS** |
| **S5** | **Negatif** | Modifikasi bit pada `signatureBase64` | `422` (`TANDA_TANGAN_TIDAK_VALID`) | **PASS** |
| **S6** | **Negatif** | Verifikasi memakai kunci publik Ed25519 milik pihak lain | `422` (`SIDIK_JARI_TIDAK_COCOK`) | **PASS** |

### b. Skenario Uji Fitur & Manajemen Kunci (`tests/kripto/manajemen-kunci-dan-fitur.test.ts` — 4 Skenario)

| ID | Jenis | Skenario Uji | Hasil Diharapkan | Status |
| --- | --- | --- | --- | --- |
| **F1** | Positif | `AUDITOR` melakukan `ROTASI_NORMAL` | Kunci lama `ROTATED` (dokumen historis tetap `200`), dokumen baru pakai `keyId` baru | **PASS** |
| **F2** | **Negatif** | `AUDITOR` melakukan `CABUT_KOMPROMI`, lalu verifikasi dokumen dari kunci `REVOKED` | Kunci dicabut `REVOKED`, kunci pengganti `ACTIVE`, verifikasi lama ditolak `422` (`KUNCI_DICABUT_KOMPROMI`) | **PASS** |
| **F3** | **Negatif** | Peran `USER` mencoba memanggil `POST /api/v1/kripto/rotasi` | `403 Forbidden` (`application/problem+json`) | **PASS** |
| **F4** | **Manfaat Sebelum–Sesudah** | Membandingkan manipulasi ekspor JSON polos vs ekspor bertanda tangan Ed25519 | Sebelum fitur: manipulasi `"Aman"` → `"Mencurigakan"` lolos `JSON.parse`; Sesudah fitur: langsung ditolak `422` | **PASS** |
