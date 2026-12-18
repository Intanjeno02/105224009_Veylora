# Catatan Pemanfaatan AI (`AI_LOG.md`)

**Nama/NIM:** Intan Rhevita Arselina Suryana / 105224009  
**Repositori:** `105224009_Veylora`  
**Alat AI yang Digunakan:** Antigravity (AI Coding Assistant di IDE)

---

## Ringkasan Pemanfaatan AI pada Tugas 3 Kriptografi (`kripto-v0.3`)

| Tahap | Perintah / Tujuan Utama | Bagian yang Dibantu AI | Cara Verifikasi Mandiri |
| --- | --- | --- | --- |
| **1. Audit Awal** | Mengaudit branch `praktikum-pemweb` (`77bceac`) dan referensi `kripto` (`fdbe23d`) sebelum menulis kode. | Pemetaan modul kripto simetris yang sudah ada (`lib/vault-crypto.ts`) dan perumusan rencana integrasi kunci publik Ed25519. | Memeriksa langsung isi branch dengan `git ls-tree` dan `git show`. |
| **2. Implementasi Kunci Publik & Manajemen Kunci** | Membangun modul Ed25519 (`lib/kripto/manajemen-kunci.ts`, `lib/kripto/tanda-tangan.ts`) dan endpoint `/api/v1/kripto/*` secara *fail-closed*. | Penulisan kode menggunakan API standar resmi `node:crypto` (`generateKeyPairSync("ed25519")`, `sign`, `verify`, `createHash("sha256")`), tanpa algoritma buatan sendiri. | Memeriksa parameter sesuai dokumentasi resmi Node.js & RFC 8032, serta menjalankan `npx tsc --noEmit` dan `npm run lint`. |
| **3. Pengujian & Benchmark** | Membuat uji otomatis Bagian A3 (6 skenario) & B4 (4 skenario) serta benchmark nyata Ed25519 vs ECDSA P-256 vs RSA-PSS 2048. | Penulisan `tests/kripto/alur-utama-kunci-publik.test.ts`, `tests/kripto/manajemen-kunci-dan-fitur.test.ts`, dan `scripts/benchmark-kunci-publik.ts`. | Menjalankan `npx tsx scripts/benchmark-kunci-publik.ts` dan `npx vitest run` hingga seluruh **58/58 uji lulus** menggunakan data sintetis. |
| **4. Dokumentasi** | Menyusun `docs/kriptografi/rancangan-kunci-publik.md`, `KEPUTUSAN.md`, `AI_LOG.md`, dan pembaruan `README.md`. | Penyusunan tabel peran kunci, diagram alur data Mermaid, analisis alternatif & konsekuensi, serta ringkasan hasil uji. | Mencocokkan seluruh angka benchmark, nama file, endpoint, dan hasil uji dengan keluaran terminal aktual serta memastikan 0 kunci privat/secrets di repositori. |

**Pernyataan Integritas:** Seluruh mekanisme kriptografi menggunakan pustaka standar resmi (`node:crypto` / Web Crypto API), tidak ada rahasia atau data pribadi nyata yang dimasukkan ke dalam prompt maupun repositori, dan seluruh hasil kode telah diverifikasi melalui pengujian otomatis.
