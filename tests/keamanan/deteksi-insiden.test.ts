import { describe, it, expect } from "vitest";
import {
  KONFIGURASI_DETEKSI_AWAL,
  KONFIGURASI_DETEKSI_TUNED,
  evaluasiAturanDeteksi,
  type LogKeamananEvent,
} from "@/lib/deteksi-insiden";

describe("Mesin Deteksi Insiden Keamanan (sec-0.3)", () => {
  const base = Date.parse("2026-12-18T05:00:00.000Z");
  const ts = (sec: number) => new Date(base + sec * 1000).toISOString();

  const sampleLogs: LogKeamananEvent[] = [
    // Skenario 1 (TP): Brute-force 6x dalam 25 detik
    ...[0, 5, 10, 15, 20, 25].map((s) => ({
      waktu: ts(s),
      jenis: "autentikasi_gagal" as const,
      userId: "tamu",
      rute: "POST /masuk",
      sumberIp: "198.51.100.42",
      kodeStatus: 401,
    })),
    // Skenario 2 (TP): IDOR/RBAC 3x dalam 15 detik
    ...[2, 7, 12].map((s) => ({
      waktu: ts(s),
      jenis: "akses_ditolak" as const,
      userId: "u-budi-demo",
      rute: "PATCH /api/v1/items/[id]",
      kodeStatus: 404,
    })),
    // Skenario 3 (TP): SSRF/Injection 2x dalam 10 detik
    ...[4, 9].map((s) => ({
      waktu: ts(s),
      jenis: "input_tidak_valid" as const,
      userId: "u-prober-demo",
      rute: "POST /api/v1/check-url",
      sumberIp: "203.0.113.88",
      kodeStatus: 422,
    })),
    // Skenario 4 (FP sebelum tuning): Pengguna normal salah ketik 2x
    {
      waktu: ts(1),
      jenis: "autentikasi_gagal",
      userId: "u-ani-demo",
      rute: "POST /masuk",
      sumberIp: "198.51.100.10",
      kodeStatus: 401,
    },
    {
      waktu: ts(18),
      jenis: "autentikasi_gagal",
      userId: "u-ani-demo",
      rute: "POST /masuk",
      sumberIp: "198.51.100.10",
      kodeStatus: 401,
    },
  ];

  it("memicu 4 alert (3 TP + 1 FP) pada konfigurasi awal yang terlalu sensitif", () => {
    const alerts = evaluasiAturanDeteksi(sampleLogs, KONFIGURASI_DETEKSI_AWAL);
    expect(alerts).toHaveLength(4);
    expect(alerts.some((a) => a.aktor === "198.51.100.10")).toBe(true);
  });

  it("memicu tepat 3 alert True Positive (RULE-01, RULE-02, RULE-03) dan 0 False Positive setelah tuning", () => {
    const alerts = evaluasiAturanDeteksi(sampleLogs, KONFIGURASI_DETEKSI_TUNED);
    expect(alerts).toHaveLength(3);
    expect(alerts.map((a) => a.ruleId).sort()).toEqual([
      "RULE-01",
      "RULE-02",
      "RULE-03",
    ]);
    expect(alerts.some((a) => a.aktor === "198.51.100.10")).toBe(false);
  });
});
