import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/log-keamanan", () => ({
  catatKejadian: vi.fn(),
}));
vi.mock("@/lib/eksternal/reputasi-url", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/eksternal/reputasi-url")
  >("@/lib/eksternal/reputasi-url");
  return {
    ...actual,
    periksaDomainEksternal: vi.fn(),
  };
});

import { ambilSesi } from "@/lib/dal";
import { periksaDomainEksternal } from "@/lib/eksternal/reputasi-url";
import { POST } from "@/app/api/v1/check-url/route";

describe("Route Handler POST /api/v1/check-url", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak permintaan tanpa sesi dengan 401 Problem Details", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const req = new Request("http://localhost:3000/api/v1/check-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://github.com" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("mengembalikan 400 saat body bukan JSON valid", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-1", role: "USER" });

    const req = new Request("http://localhost:3000/api/v1/check-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{json-rusak",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("menolak host privat (SSRF) seperti http://127.0.0.1 dengan 422 Problem Details", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-1", role: "USER" });

    const req = new Request("http://localhost:3000/api/v1/check-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "http://127.0.0.1:8080/admin" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(periksaDomainEksternal).not.toHaveBeenCalled();
  });

  it("mengembalikan 503 Problem Details saat layanan eksternal tidak dapat dihubungi", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-1", role: "USER" });
    vi.mocked(periksaDomainEksternal).mockResolvedValueOnce(null);

    const req = new Request("http://localhost:3000/api/v1/check-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://github.com" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("mengembalikan 200 OK dengan verifikasiDomain dan Cache-Control no-store saat berhasil", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-1", role: "USER" });
    vi.mocked(periksaDomainEksternal).mockResolvedValueOnce({
      domain: "github.com",
      statusDns: "AKTIF",
      kodeDns: 0,
      dnssecValid: true,
      jumlahRecord: 1,
      sumber: "Cloudflare DoH",
      diperiksaPada: "2026-12-18T05:00:00.000Z",
    });

    const req = new Request("http://localhost:3000/api/v1/check-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://github.com" }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(body.data.domain).toBe("github.com");
    expect(body.data.verifikasiDomain.statusDns).toBe("AKTIF");
  });
});
