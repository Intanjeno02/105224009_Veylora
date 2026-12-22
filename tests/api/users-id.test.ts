import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import prisma from "@/lib/prisma";
import { GET, PATCH, DELETE } from "@/app/api/v1/users/[id]/route";
import { GET as GET_SETTINGS } from "@/app/api/v1/users/[id]/settings/route";

describe("Route Handler /api/v1/users/[id] & settings", () => {
  let seededUserId = "";

  const ctx = (id: string) => ({
    params: Promise.resolve({ id }),
  });

  beforeEach(async () => {
    if (
      !process.env.DATABASE_URL?.includes("produk_test") &&
      !process.env.DATABASE_URL?.includes("_uji")
    ) {
      throw new Error(
        "DATABASE_URL uji harus mengarah ke basis data uji (produk_test / *_uji)."
      );
    }
    vi.clearAllMocks();
    await prisma.user.deleteMany();
    const created = await prisma.user.create({
      data: {
        username: "detail_uji_1",
        passwordHash: "$2b$12$dummyhashforunittest0000000000000000000000000000000",
        settings: {
          create: {
            displayName: "Detail Uji",
            notifications: true,
          },
        },
      },
    });
    seededUserId = created.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/v1/users/[id] mengembalikan 200 untuk ID yang ada", async () => {
    const req = new Request(`http://localhost:3000/api/v1/users/${seededUserId}`);
    const res = await GET(req, ctx(seededUserId));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.id).toBe(seededUserId);
    expect(json.data.username).toBe("detail_uji_1");
    expect(json.data.passwordHash).toBeUndefined();
  });

  it("GET /api/v1/users/[id] mengembalikan 404 Problem Details untuk ID tidak ada", async () => {
    const req = new Request("http://localhost:3000/api/v1/users/tidak_ada_123");
    const res = await GET(req, ctx("tidak_ada_123"));
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(json.status).toBe(404);
  });

  it("GET /api/v1/users/[id]/settings mengembalikan 200 untuk relasi UserSettings", async () => {
    const req = new Request(
      `http://localhost:3000/api/v1/users/${seededUserId}/settings`
    );
    const res = await GET_SETTINGS(req, ctx(seededUserId));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.userId).toBe(seededUserId);
    expect(json.data.displayName).toBe("Detail Uji");
    expect(json.data.notifications).toBe(true);
  });

  it("PATCH /api/v1/users/[id] mengembalikan 200 dan memanggil revalidateTag", async () => {
    const req = new Request(`http://localhost:3000/api/v1/users/${seededUserId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: "Nama Diperbarui",
        notifications: false,
      }),
    });

    const res = await PATCH(req, ctx(seededUserId));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.settings.displayName).toBe("Nama Diperbarui");
    expect(json.data.settings.notifications).toBe(false);
    expect(revalidateTag).toHaveBeenCalledWith("users", "max");
  });

  it("PATCH /api/v1/users/[id] mengembalikan 422 Problem Details untuk body kosong", async () => {
    const req = new Request(`http://localhost:3000/api/v1/users/${seededUserId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    const res = await PATCH(req, ctx(seededUserId));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(json.status).toBe(422);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE /api/v1/users/[id] mengembalikan 204 tanpa body, memanggil revalidateTag, lalu GET menjadi 404", async () => {
    const delReq = new Request(
      `http://localhost:3000/api/v1/users/${seededUserId}`,
      { method: "DELETE" }
    );
    const delRes = await DELETE(delReq, ctx(seededUserId));

    expect(delRes.status).toBe(204);
    expect(await delRes.text()).toBe("");
    expect(revalidateTag).toHaveBeenCalledWith("users", "max");

    const getReq = new Request(
      `http://localhost:3000/api/v1/users/${seededUserId}`
    );
    const getRes = await GET(getReq, ctx(seededUserId));
    expect(getRes.status).toBe(404);
  });

  it("DELETE /api/v1/users/[id] mengembalikan 404 Problem Details untuk ID tidak ada", async () => {
    const req = new Request("http://localhost:3000/api/v1/users/tidak_ada_123", {
      method: "DELETE",
    });
    const res = await DELETE(req, ctx("tidak_ada_123"));
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(json.status).toBe(404);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
