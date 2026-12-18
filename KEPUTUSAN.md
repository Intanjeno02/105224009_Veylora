# Keputusan Desain Kriptografi Kunci Publik (`KEPUTUSAN.md`)

**Produk:** Veylora (`105224009_Veylora`) — Tugas 3 Kriptografi (`kripto-v0.3`)  
**Keputusan:** Memilih **Ed25519 (RFC 8032)** melalui API resmi Node.js `node:crypto` untuk tanda tangan digital integritas ekspor brankas dan laporan keamanan Veylora, dipadukan dengan registri kunci publik ber-sidik jari **SHA-256** serta siklus hidup kunci (`ACTIVE` / `ROTATED` / `REVOKED`).

---

## 1. Perbandingan Alternatif Algoritma

| Kriteria | Alternatif 1: **Ed25519 (RFC 8032)** *(Dipilih)* | Alternatif 2: ECDSA P-256 (SHA-256) | Alternatif 3: RSA-PSS 2048 (SHA-256) |
| --- | --- | --- | --- |
| **Keamanan & Risiko Nonce** | **Tanda tangan deterministik** (tidak bergantung pada RNG *per-signature*, kebal serangan *nonce reuse* seperti insiden PS3/ECDSA). | Memerlukan nonce acak `k` (kecuali RFC 6979); kegagalan RNG dapat membocorkan kunci privat secara penuh. | Aman dengan padding PSS, namun ukuran kunci 2048-bit mendekati batas rekomendasi jangka panjang (NIST menyarankan ≥ 3072-bit). |
| **Ukuran Kunci Publik (SPKI DER)** | **44 byte** (terkecil) | 91 byte (~2,1× lebih besar) | 294 byte (~6,7× lebih besar) |
| **Ukuran Tanda Tangan** | **64 byte** (tetap) | ~70–72 byte (ASN.1 DER bervariasi) | 256 byte (4× lebih besar) |
| **Kecepatan Pembangkitan Kunci** | **0,802 ms** | 0,125 ms | 54,689 ms (~68× lebih lambat) |
| **Kecepatan Sign (rata-rata 100×)** | **0,0521 ms** | 0,0314 ms | 0,6300 ms (~12× lebih lambat) |
| **Kecepatan Verify (rata-rata 100×)** | **0,1095 ms** | 0,0695 ms | 0,0425 ms |
| **Kesederhanaan Parameter** | Tanpa parameter kurva/padding yang rawan salah konfigurasi (`sign(null, ...)`). | Harus memilih kurva (`prime256v1`) dan format encoding (`der` vs `ieee-p1363`). | Wajib menyetel `modulusLength`, `RSA_PKCS1_PSS_PADDING`, dan `saltLength` secara tepat. |

---

## 2. Bukti Benchmark Nyata (`scripts/benchmark-kunci-publik.ts`)

Pengukuran dijalankan langsung pada lingkungan proyek (Node.js `v26.7.0`, 100 iterasi penandatanganan & verifikasi payload ekspor brankas sintetis):

```text
┌─────────┬──────────────────────────┬──────────┬───────────┬─────────────┬──────────┬─────────────┐
│ (index) │ algoritma                │ keygenMs │ signAvgMs │ verifyAvgMs │ sigBytes │ pubDerBytes │
├─────────┼──────────────────────────┼──────────┼───────────┼─────────────┼──────────┼─────────────┤
│ 0       │ 'Ed25519 (RFC 8032)'     │ 0.802    │ 0.0521    │ 0.1095      │ 64       │ 44          │
│ 1       │ 'ECDSA P-256 (SHA-256)'  │ 0.125    │ 0.0314    │ 0.0695      │ 71       │ 91          │
│ 2       │ 'RSA-PSS 2048 (SHA-256)' │ 54.689   │ 0.63      │ 0.0425      │ 256      │ 294         │
└─────────┴──────────────────────────┴──────────┴───────────┴─────────────┴──────────┴─────────────┘
```

**Alasan Memilih Ed25519:**
1. **Aman secara bawaan (*misuse-resistant*)**: Tidak ada pemilihan kurva/padding yang rentan salah konfigurasi dan kebal terhadap kerentanan *nonce reuse* pada ECDSA.
2. **Efisien untuk ekspor & rotasi darurat**: Pembangkitan kunci baru saat penanganan kompromi hanya butuh **0,802 ms** (bandingkan dengan RSA 2048 yang butuh **54,689 ms**), dan overhead tanda tangan hanya **64 byte** sehingga dokumen ekspor JSON tetap ringkas.
3. **Didukung resmi**: Tersedia langsung pada modul bawaan `node:crypto` (RFC 8032) tanpa dependensi eksternal tambahan.

---

## 3. Konsekuensi Desain

- **Positif**: Implementasi ringkas, latensi sign/verify sub-milidetik (< 0,11 ms), ukuran payload ekspor minimal, dan verifikasi *fail-closed* deterministik.
- **Trade-off**:
  1. Ed25519 belum didukung oleh beberapa sistem *enterprise* lama yang masih mewajibkan FIPS 140-2 RSA/ECDSA P-256.
  2. Penyimpanan registri kunci saat ini masih di memori server (*in-memory*); untuk deployment multi-replica diperlukan penyimpanan terpusat berenkripsi / KMS (mis. HashiCorp Vault atau AWS KMS).
  3. Diperlukan serialisasi JSON kanonik (`kanonisasiJson`) sebelum penandatanganan agar perbedaan urutan key JSON tidak menyebabkan penolakan palsu.

---

## 4. Pemicu Peninjauan Ulang (*Review Triggers*)

Keputusan ini **wajib ditinjau ulang** apabila terjadi salah satu kondisi berikut:
1. **Standar Pasca-Kuantum (PQC)**: Kebutuhan kepatuhan terhadap algoritma tanda tangan tahan kuantum **NIST FIPS 204 (ML-DSA / Dilithium)** atau skema hibrida Ed25519 + ML-DSA pada produksi jangka panjang.
2. **Persyaratan Kepatuhan Interoperabilitas**: Integrasi dengan sistem mitra/eksternal yang secara ketat mewajibkan sertifikat X.509 berbasis ECDSA P-256 atau RSA-PSS 3072.
3. **Skala Multi-Instance / Produksi**: Saat Veylora dijalankan pada lebih dari satu instance server, mekanisme penyimpanan kunci harus dipindahkan dari memori proses ke KMS/HSM eksternal dengan rotasi otomatis.
4. **Temuan Kerentanan / Deprekasi**: Adanya advisory keamanan pada implementasi OpenSSL/Node.js Ed25519 yang memengaruhi versi runtime yang digunakan.
