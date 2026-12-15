import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  default: {
    vaultItem: {
      findMany: vi.fn(),
    },
  },
}));

import { ambilSesi } from "@/lib/dal";
import prisma from "@/lib/prisma";
import { GET } from "@/app/api/v1/items/route";

describe("Mitigasi A05 SQL Injection — GET /api/v1/items?q=", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak permintaan tanpa sesi dengan status 401", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const req = new Request("http://localhost:3000/api/v1/items?q=github");
    const res = await GET(req);

    expect(res.status).toBe(401);
    expect(prisma.vaultItem.findMany).not.toHaveBeenCalled();
  });

  it("memperlakukan input karakter SQL khusus sebagai teks biasa lewat Prisma findMany (take: 50) dan mengembalikan []", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-budi" });
    vi.mocked(prisma.vaultItem.findMany).mockResolvedValueOnce([]);

    const payload = "%' OR 1=1-- ";
    const req = new Request(
      `http://localhost:3000/api/v1/items?q=${encodeURIComponent(payload)}`
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data).toEqual([]);
    expect(prisma.vaultItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          pemilikId: "u-budi",
          name: {
            contains: "%' OR 1=1--",
            mode: "insensitive",
          },
        },
        take: 50,
      })
    );
  });

  it("menolak kata kunci pencarian lebih dari 50 karakter dengan status 422", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-budi" });

    const longQuery = "a".repeat(51);
    const req = new Request(
      `http://localhost:3000/api/v1/items?q=${encodeURIComponent(longQuery)}`
    );
    const res = await GET(req);

    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(prisma.vaultItem.findMany).not.toHaveBeenCalled();
  });
});
