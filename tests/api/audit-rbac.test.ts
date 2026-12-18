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
vi.mock("@/lib/prisma", () => ({
  default: {
    user: { count: vi.fn() },
    vaultItem: { count: vi.fn() },
    userSettings: { count: vi.fn() },
  },
}));

import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import prisma from "@/lib/prisma";
import { GET } from "@/app/api/v1/audit/ringkasan/route";

describe("RBAC 2 Peran (USER vs AUDITOR) — GET /api/v1/audit/ringkasan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak Tamu (tanpa sesi) dengan 401 Problem Details dan mencatat kejadian", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const res = await GET();

    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(catatKejadian).toHaveBeenCalledWith(
      "autentikasi_gagal",
      expect.objectContaining({
        userId: null,
        rute: "GET /api/v1/audit/ringkasan",
      })
    );
    expect(prisma.user.count).not.toHaveBeenCalled();
  });

  it("menolak peran USER (tidak berizin) dengan 403 Forbidden Problem Details", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-user-1", role: "USER" });

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(body.title).toBe("Forbidden");
    expect(catatKejadian).toHaveBeenCalledWith(
      "akses_ditolak",
      expect.objectContaining({
        userId: "u-user-1",
        rute: "GET /api/v1/audit/ringkasan",
      })
    );
    expect(prisma.user.count).not.toHaveBeenCalled();
  });

  it("mengizinkan peran AUDITOR dengan 200 OK, Cache-Control no-store, dan statistik agregat aman", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({
      id: "u-auditor-1",
      role: "AUDITOR",
    });
    vi.mocked(prisma.user.count).mockResolvedValueOnce(12);
    vi.mocked(prisma.vaultItem.count).mockResolvedValueOnce(34);
    vi.mocked(prisma.userSettings.count).mockResolvedValueOnce(5);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(body.data.totalPengguna).toBe(12);
    expect(body.data.totalVaultItem).toBe(34);
    expect(body.data.penggunaNotifikasiAktif).toBe(5);
    expect(typeof body.data.diambilPada).toBe("string");
  });
});
