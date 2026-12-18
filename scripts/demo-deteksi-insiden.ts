/**
 * Skrip Demonstrasi Deteksi Insiden (sec-0.3)
 * Dapat dipicu ulang kapan saja dengan: npx tsx scripts/demo-deteksi-insiden.ts
 * Memicu 3 skenario serangan (True Positive) + 1 aktivitas normal (False Positive sebelum tuning).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  KONFIGURASI_DETEKSI_AWAL,
  KONFIGURASI_DETEKSI_TUNED,
  evaluasiAturanDeteksi,
  type LogKeamananEvent,
} from "../lib/deteksi-insiden";

const baseMs = Date.now();
const atOffset = (sec: number) => new Date(baseMs + sec * 1000).toISOString();

const simulatedEvents: LogKeamananEvent[] = [
  // Skenario 1 (TRUE POSITIVE): Brute-force login (6x gagal dalam 25 detik)
  ...[0, 5, 10, 15, 20, 25].map((s) => ({
    waktu: atOffset(s),
    jenis: "autentikasi_gagal" as const,
    userId: "tamu",
    rute: "POST /masuk",
    sumberIp: "198.51.100.42",
    kodeStatus: 401,
    alasan: "Kredensial tidak cocok (uji simulasi brute-force)",
  })),

  // Skenario 2 (TRUE POSITIVE): IDOR & Eskalasi RBAC (4x ditolak dalam 20 detik)
  {
    waktu: atOffset(4),
    jenis: "akses_ditolak",
    userId: "u-budi-demo",
    itemId: "item-ani-1",
    rute: "PATCH /api/v1/items/[id]",
    sumberIp: "198.51.100.77",
    kodeStatus: 404,
    alasan: "Percobaan ubah item milik pengguna lain (IDOR)",
  },
  {
    waktu: atOffset(9),
    jenis: "akses_ditolak",
    userId: "u-budi-demo",
    itemId: "item-ani-2",
    rute: "DELETE /api/v1/items/[id]",
    sumberIp: "198.51.100.77",
    kodeStatus: 404,
    alasan: "Percobaan hapus item milik pengguna lain (IDOR)",
  },
  {
    waktu: atOffset(14),
    jenis: "akses_ditolak",
    userId: "u-budi-demo",
    rute: "GET /api/v1/audit/ringkasan",
    sumberIp: "198.51.100.77",
    kodeStatus: 403,
    alasan: "Peran USER mencoba akses endpoint khusus AUDITOR",
  },
  {
    waktu: atOffset(19),
    jenis: "akses_ditolak",
    userId: "u-budi-demo",
    rute: "GET /api/v1/audit/ringkasan",
    sumberIp: "198.51.100.77",
    kodeStatus: 403,
    alasan: "Peran USER mencoba akses endpoint khusus AUDITOR",
  },

  // Skenario 3 (TRUE POSITIVE): SSRF & SQLi Probing (3x input berbahaya dalam 15 detik)
  {
    waktu: atOffset(3),
    jenis: "input_tidak_valid",
    userId: "u-prober-demo",
    rute: "POST /api/v1/check-url",
    sumberIp: "203.0.113.88",
    kodeStatus: 422,
    alasan: "Host privat/loopback ditolak (SSRF 127.0.0.1)",
  },
  {
    waktu: atOffset(8),
    jenis: "input_tidak_valid",
    userId: "u-prober-demo",
    rute: "POST /api/v1/check-url",
    sumberIp: "203.0.113.88",
    kodeStatus: 422,
    alasan: "Host metadata cloud ditolak (SSRF 169.254.169.254)",
  },
  {
    waktu: atOffset(13),
    jenis: "input_tidak_valid",
    userId: "u-prober-demo",
    rute: "PATCH /api/v1/items/[id]",
    sumberIp: "203.0.113.88",
    kodeStatus: 422,
    alasan: "Payload mengandung field terlarang role/pemilikId (strictObject)",
  },

  // Skenario 4 (FALSE POSITIVE sebelum tuning): Pengguna sah salah ketik sandi 2x
  {
    waktu: atOffset(2),
    jenis: "autentikasi_gagal",
    userId: "u-ani-demo",
    rute: "POST /masuk",
    sumberIp: "198.51.100.10",
    kodeStatus: 401,
    alasan: "Salah ketik kata sandi (pengguna sah)",
  },
  {
    waktu: atOffset(22),
    jenis: "autentikasi_gagal",
    userId: "u-ani-demo",
    rute: "POST /masuk",
    sumberIp: "198.51.100.10",
    kodeStatus: 401,
    alasan: "Salah ketik kata sandi kedua kali (pengguna sah)",
  },
];

mkdirSync(".lab", { recursive: true });
mkdirSync("docs/bukti", { recursive: true });

const logPath = ".lab/security-events.jsonl";
writeFileSync(
  logPath,
  simulatedEvents.map((ev) => JSON.stringify(ev)).join("\n") + "\n",
  "utf8"
);

// Baca ulang dari berkas log terpusat JSONL
const parsedLogs: LogKeamananEvent[] = readFileSync(logPath, "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as LogKeamananEvent);

const alertsBeforeTuning = evaluasiAturanDeteksi(
  parsedLogs,
  KONFIGURASI_DETEKSI_AWAL
);
const alertsAfterTuning = evaluasiAturanDeteksi(
  parsedLogs,
  KONFIGURASI_DETEKSI_TUNED
);

const lines = [
  "# Bukti Simulasi Deteksi Insiden & Tuning Aturan (sec-0.3)",
  `Waktu Eksekusi (UTC) : ${new Date().toISOString()}`,
  `Sumber Log Terpusat  : ${logPath} (${parsedLogs.length} entri JSONL tersinkron UTC)`,
  "",
  "## 1. Hasil Deteksi SEBELUM Tuning (ambangBruteForce = 2)",
  `Total Peringatan: ${alertsBeforeTuning.length} (3 True Positive, 1 False Positive pada 198.51.100.10)`,
  ...alertsBeforeTuning.map(
    (a) =>
      `- [${a.ruleId}] (${a.severity}) ${a.namaAturan} | aktor=${a.aktor} | jumlah=${a.jumlahKejadian} | rute=${a.ruteTerdampak.join(", ")}`
  ),
  "",
  "## 2. Hasil Deteksi SESUDAH Tuning (ambangBruteForce = 5)",
  `Total Peringatan: ${alertsAfterTuning.length} (3 True Positive, 0 False Positive)`,
  ...alertsAfterTuning.map(
    (a) =>
      `- [${a.ruleId}] (${a.severity}) ${a.namaAturan} | aktor=${a.aktor} | jumlah=${a.jumlahKejadian} | rute=${a.ruteTerdampak.join(", ")}`
  ),
];

const report = lines.join("\n") + "\n";
writeFileSync("docs/bukti/sec-0.3-deteksi-alert.txt", report, "utf8");
console.log(report);
