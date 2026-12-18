export type LogKeamananEvent = {
  waktu: string;
  jenis: "akses_ditolak" | "autentikasi_gagal" | "input_tidak_valid";
  userId: string;
  itemId?: string | number;
  rute: string;
  alasan?: string;
  sumberIp?: string;
  kodeStatus?: number;
};

export type KonfigurasiDeteksi = {
  jendelaDetik: number;
  ambangBruteForce: number;
  ambangIdorRbac: number;
  ambangInjeksi: number;
};

export const KONFIGURASI_DETEKSI_AWAL: KonfigurasiDeteksi = {
  jendelaDetik: 60,
  ambangBruteForce: 2, // Terlalu sensitif: memicu false positive saat pengguna salah ketik 2x
  ambangIdorRbac: 3,
  ambangInjeksi: 2,
};

export const KONFIGURASI_DETEKSI_TUNED: KonfigurasiDeteksi = {
  jendelaDetik: 60,
  ambangBruteForce: 5, // Hasil tuning: menyaring salah ketik normal (1-2x) sambil tetap menangkap brute-force
  ambangIdorRbac: 3,
  ambangInjeksi: 2,
};

export type PeringatanKeamanan = {
  ruleId: "RULE-01" | "RULE-02" | "RULE-03";
  namaAturan: string;
  severity: "MEDIUM" | "HIGH" | "CRITICAL";
  aktor: string;
  jumlahKejadian: number;
  waktuMulai: string;
  waktuTerakhir: string;
  ruteTerdampak: string[];
  rekomendasi: string;
};

function evaluasiJendela(
  events: LogKeamananEvent[],
  ambang: number,
  jendelaMs: number
): { count: number; start: string; end: string; routes: string[] } | null {
  if (events.length < ambang) return null;

  const sorted = [...events].sort(
    (a, b) => Date.parse(a.waktu) - Date.parse(b.waktu)
  );

  for (let i = 0; i < sorted.length; i++) {
    const startMs = Date.parse(sorted[i].waktu);
    const inWindow = sorted.filter((ev) => {
      const t = Date.parse(ev.waktu);
      return t >= startMs && t <= startMs + jendelaMs;
    });

    if (inWindow.length >= ambang) {
      return {
        count: inWindow.length,
        start: inWindow[0].waktu,
        end: inWindow[inWindow.length - 1].waktu,
        routes: Array.from(new Set(inWindow.map((e) => e.rute))),
      };
    }
  }

  return null;
}

/**
 * Mengevaluasi log keamanan terstruktur (UTC ISO-8601) terhadap 3 aturan deteksi insiden:
 * - RULE-01: Brute-force / Credential Stuffing (autentikasi_gagal berulang)
 * - RULE-02: IDOR / Eskalasi Hak Akses RBAC (akses_ditolak berulang)
 * - RULE-03: Probing SQL Injection / SSRF (input_tidak_valid berulang)
 */
export function evaluasiAturanDeteksi(
  events: LogKeamananEvent[],
  config: KonfigurasiDeteksi = KONFIGURASI_DETEKSI_TUNED
): PeringatanKeamanan[] {
  const alerts: PeringatanKeamanan[] = [];
  const jendelaMs = config.jendelaDetik * 1000;

  // RULE-01: Brute-force berdasarkan sumberIp (atau userId)
  const authFailures = new Map<string, LogKeamananEvent[]>();
  for (const ev of events) {
    if (ev.jenis !== "autentikasi_gagal") continue;
    const key = ev.sumberIp ?? ev.userId;
    authFailures.set(key, [...(authFailures.get(key) ?? []), ev]);
  }
  for (const [aktor, list] of authFailures.entries()) {
    const hit = evaluasiJendela(list, config.ambangBruteForce, jendelaMs);
    if (hit) {
      alerts.push({
        ruleId: "RULE-01",
        namaAturan: "Deteksi Brute-Force / Credential Stuffing",
        severity: "HIGH",
        aktor,
        jumlahKejadian: hit.count,
        waktuMulai: hit.start,
        waktuTerakhir: hit.end,
        ruteTerdampak: hit.routes,
        rekomendasi:
          "Aktifkan blokir sementara IP sumber, verifikasi rateLimit Better Auth, dan pantau akun target.",
      });
    }
  }

  // RULE-02: IDOR / RBAC Probing berdasarkan userId
  const accessDenied = new Map<string, LogKeamananEvent[]>();
  for (const ev of events) {
    if (ev.jenis !== "akses_ditolak") continue;
    const key = ev.userId;
    accessDenied.set(key, [...(accessDenied.get(key) ?? []), ev]);
  }
  for (const [aktor, list] of accessDenied.entries()) {
    const hit = evaluasiJendela(list, config.ambangIdorRbac, jendelaMs);
    if (hit) {
      alerts.push({
        ruleId: "RULE-02",
        namaAturan: "Deteksi Probing IDOR / Eskalasi Peran RBAC",
        severity: "HIGH",
        aktor,
        jumlahKejadian: hit.count,
        waktuMulai: hit.start,
        waktuTerakhir: hit.end,
        ruteTerdampak: hit.routes,
        rekomendasi:
          "Cabut sesi pengguna di tabel Session PostgreSQL dan audit riwayat permintaan akun tersebut.",
      });
    }
  }

  // RULE-03: SQL Injection / SSRF Probing berdasarkan sumberIp atau userId
  const invalidInputs = new Map<string, LogKeamananEvent[]>();
  for (const ev of events) {
    if (ev.jenis !== "input_tidak_valid") continue;
    const key = ev.sumberIp ?? ev.userId;
    invalidInputs.set(key, [...(invalidInputs.get(key) ?? []), ev]);
  }
  for (const [aktor, list] of invalidInputs.entries()) {
    const hit = evaluasiJendela(list, config.ambangInjeksi, jendelaMs);
    if (hit) {
      alerts.push({
        ruleId: "RULE-03",
        namaAturan: "Deteksi Probing SQL Injection / SSRF",
        severity: "CRITICAL",
        aktor,
        jumlahKejadian: hit.count,
        waktuMulai: hit.start,
        waktuTerakhir: hit.end,
        ruteTerdampak: hit.routes,
        rekomendasi:
          "Blokir sumber pada reverse proxy/firewall dan pastikan tidak ada bypass validasi Zod/Prisma.",
      });
    }
  }

  return alerts;
}
