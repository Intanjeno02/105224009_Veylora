import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/log-keamanan", () => ({
  catatKejadian: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  default: {
    vaultItem: {
      updateMany: vi.fn(),
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));

import { revalidateTag } from "next/cache";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import prisma from "@/lib/prisma";
import { PATCH } from "@/app/api/v1/items/[id]/route";

describe("Mitigasi A01 IDOR Strict Ownership — PATCH /api/v1/items/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak Tamu (tanpa sesi) dengan status 401 Problem Details", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const req = new Request("http://localhost:3000/api/v1/items/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Ubah Tanpa Login" }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ id: "1" }) });

    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(prisma.vaultItem.updateMany).not.toHaveBeenCalled();
  });

  it("menolak Budi (u-budi) mengubah item milik Ani dengan 404, mengunci pemilikId, dan mencatat kejadian", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-budi" });
    vi.mocked(prisma.vaultItem.updateMany).mockResolvedValueOnce({ count: 0 });

    const req = new Request("http://localhost:3000/api/v1/items/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Diambil Alih Budi" }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ id: "1" }) });

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(prisma.vaultItem.updateMany).toHaveBeenCalledWith({
      where: { id: "1", pemilikId: "u-budi" },
      data: { name: "Diambil Alih Budi" },
    });
    expect(catatKejadian).toHaveBeenCalledWith("akses_ditolak", {
      userId: "u-budi",
      itemId: "1",
      rute: "PATCH /api/v1/items/[id]",
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("mengizinkan pemilik sah (u-ani) mengubah item miliknya dengan status 200", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-ani" });
    vi.mocked(prisma.vaultItem.updateMany).mockResolvedValueOnce({ count: 1 });
    vi.mocked(prisma.vaultItem.findFirst).mockResolvedValueOnce({
      id: "1",
      name: "GitHub Ani",
      username: "ani-dev",
      email: "ani@contoh.test",
      url: "https://github.com",
      category: "Pengembangan",
      pemilikId: "u-ani",
      updatedAt: new Date("2026-12-15T00:00:00.000Z"),
    } as never);

    const req = new Request("http://localhost:3000/api/v1/items/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "GitHub Ani" }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ id: "1" }) });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.name).toBe("GitHub Ani");
    expect(prisma.vaultItem.updateMany).toHaveBeenCalledWith({
      where: { id: "1", pemilikId: "u-ani" },
      data: { name: "GitHub Ani" },
    });
    expect(revalidateTag).toHaveBeenCalledWith("items", "max");
  });

  it("menolak field ilegal seperti pemilikId atau role dengan 422 (z.strictObject)", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-budi" });

    const req = new Request("http://localhost:3000/api/v1/items/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Uji", pemilikId: "u-ani", role: "ADMIN" }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ id: "1" }) });

    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(prisma.vaultItem.updateMany).not.toHaveBeenCalled();
  });
});
