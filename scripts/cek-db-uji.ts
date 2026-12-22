import { existsSync } from "node:fs";

/**
 * Penjaga keamanan basis data uji (Modul 12):
 * Memastikan .env.test ada dan nama basis data pada DATABASE_URL memuat "_uji"
 * sebelum prisma migrate reset atau seed-uji dijalankan.
 * Tidak pernah mencetak nilai DATABASE_URL.
 */
if (!existsSync(".env.test")) {
  console.error("GAGAL: Berkas .env.test tidak ditemukan.");
  process.exit(1);
}

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) {
  console.error("GAGAL: Variabel DATABASE_URL tidak ditemukan di lingkungan uji.");
  process.exit(1);
}

let dbName = "";
try {
  const parsed = new URL(rawUrl);
  dbName = parsed.pathname.replace(/^\/+/, "");
} catch {
  console.error("GAGAL: Format DATABASE_URL tidak valid.");
  process.exit(1);
}

if (!dbName.includes("_uji")) {
  console.error(
    `GAGAL: Nama basis data "${dbName}" tidak memuat "_uji". Operasi reset/seed dibatalkan untuk melindungi basis data pengembangan.`
  );
  process.exit(1);
}

console.log(`OK: Penjaga basis data uji terverifikasi (${dbName}).`);
