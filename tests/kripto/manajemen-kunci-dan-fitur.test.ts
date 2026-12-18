import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", async () => {
  const actual = await vi.importActual<typeof import("@/lib/dal")>("@/lib/dal");
  return {
    ...actual,
    ambilSesi: vi.fn(),
  };
});
vi.mock("@/lib/log-keamanan", () => ({
  catatKejadian: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { resetRegistriKunciUntukUji } from "@/lib/kripto/manajemen-kunci";
import { POST as postTandaTangan } from "@/app/api/v1/kripto/tanda-tangan/route";
import { POST as postVerifikasi } from "@/app/api/v1/kripto/verifikasi/route";
import { POST as postRotasi } from "@/app/api/v1/kripto/rotasi/route";

describe("Bagian B4 — Manajemen Kunci, Penanganan Kompromi & Manfaat Fitur", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRegistriKunciUntukUji();
  });

  async function tandaTangani(payload: Record<string, unknown>) {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-ani-sintetis", role: "USER" });
    const req = new Request("http://localhost:3000/api/v1/kripto/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload }),
    });
    const res = await postTandaTangan(req);
    return (await res.json()).data;
  }

  it("F1 (Positif — Rotasi Normal): AUDITOR merotasi kunci; dokumen historis tetap valid, dokumen baru memakai keyId baru", async () => {
    const dokLama = await tandaTangani({ laporan: "audit-desember", totalAkun: 4 });

    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-auditor", role: "AUDITOR" });
    const rotasiRes = await postRotasi(
      new Request("http://localhost:3000/api/v1/kripto/rotasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aksi: "ROTASI_NORMAL" }),
      })
    );
    const rotasiBody = await rotasiRes.json();

    expect(rotasiRes.status).toBe(200);
    expect(rotasiBody.data.kunciLama.status).toBe("ROTATED");
    expect(rotasiBody.data.kunciBaru.status).toBe("ACTIVE");
    expect(rotasiBody.data.kunciBaru.keyId).not.toBe(dokLama.keyId);

    // Dokumen historis sebelum rotasi normal tetap valid diverifikasi
    const verLama = await postVerifikasi(
      new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dokumen: dokLama }),
      })
    );
    expect(verLama.status).toBe(200);

    // Dokumen baru otomatis menggunakan kunci aktif baru
    const dokBaru = await tandaTangani({ laporan: "audit-januari", totalAkun: 5 });
    expect(dokBaru.keyId).toBe(rotasiBody.data.kunciBaru.keyId);
  });

  it("F2 (Negatif — Penanganan Kompromi Kunci): kunci REVOKED otomatis ditolak fail-closed (422) & kunci pengganti aktif", async () => {
    const dokTerkompromi = await tandaTangani({ laporan: "ekspor-brankas", totalAkun: 2 });

    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-auditor", role: "AUDITOR" });
    const cabutRes = await postRotasi(
      new Request("http://localhost:3000/api/v1/kripto/rotasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aksi: "CABUT_KOMPROMI",
          keyId: dokTerkompromi.keyId,
          alasan: "Simulasi insiden kebocoran kunci privat server",
        }),
      })
    );
    const cabutBody = await cabutRes.json();

    expect(cabutRes.status).toBe(200);
    expect(cabutBody.data.kunciDicabut.status).toBe("REVOKED");
    expect(cabutBody.data.kunciPengganti.status).toBe("ACTIVE");

    // Dokumen yang ditandatangani dengan kunci REVOKED wajib ditolak fail-closed!
    const verRes = await postVerifikasi(
      new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dokumen: dokTerkompromi }),
      })
    );
    const verBody = await verRes.json();

    expect(verRes.status).toBe(422);
    expect(verBody.errors.verifikasi).toContain("KUNCI_DICABUT_KOMPROMI");
  });

  it("F3 (Negatif — RBAC Manajemen Kunci): peran USER ditolak 403 Forbidden saat mencoba rotasi kunci", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-user-biasa", role: "USER" });
    const res = await postRotasi(
      new Request("http://localhost:3000/api/v1/kripto/rotasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aksi: "ROTASI_NORMAL" }),
      })
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("F4 (Bukti Manfaat Sebelum vs Sesudah): manipulasi ekspor polos lolos sebelum fitur, namun ditolak 422 sesudah fitur Ed25519", async () => {
    // SEBELUM FITUR: Ekspor JSON polos tanpa tanda tangan kriptografi
    const eksporPolos = JSON.stringify({ layanan: "GitHub", statusKeamanan: "Aman" });
    const eksporPolosDimodifikasi = eksporPolos.replace("Aman", "Mencurigakan");
    const parsedPolos = JSON.parse(eksporPolosDimodifikasi) as {
      statusKeamanan: string;
    };
    // Tanpa tanda tangan, aplikasi tidak mendeteksi perubahan diam-diam
    expect(parsedPolos.statusKeamanan).toBe("Mencurigakan");

    // SESUDAH FITUR: Ekspor bertanda tangan Ed25519
    const dokResmi = await tandaTangani({ layanan: "GitHub", statusKeamanan: "Aman" });
    const dokDimodifikasi = {
      ...dokResmi,
      payload: { layanan: "GitHub", statusKeamanan: "Mencurigakan" },
    };

    const verRes = await postVerifikasi(
      new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dokumen: dokDimodifikasi }),
      })
    );
    // Dengan fitur Ed25519, manipulasi langsung terdeteksi & ditolak fail-closed!
    expect(verRes.status).toBe(422);
  });
});
