import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import prisma from "@/lib/prisma";
import { GET, POST } from "@/app/api/v1/users/route";

describe("Route Handler /api/v1/users (koleksi)", () => {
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
    await prisma.user.create({
      data: {
        username: "user_uji_1",
        passwordHash: "$2b$12$dummyhashforunittest0000000000000000000000000000000",
        settings: {
          create: {
            displayName: "Pengguna Uji 1",
            notifications: true,
          },
        },
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/v1/users mengembalikan 200 dengan satu data dan meta paginasi", async () => {
    const req = new Request("http://localhost:3000/api/v1/users?page=1&limit=10");
    const res = await GET(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(json.data)).toBe(true);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].username).toBe("user_uji_1");
    expect(json.data[0].passwordHash).toBeUndefined();
    expect(json.meta).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });

  it.each([
    ["limit melebihi batas maksimum 50", "http://localhost:3000/api/v1/users?limit=100"],
    ["notifications bukan boolean valid", "http://localhost:3000/api/v1/users?notifications=bukanbool"],
  ])("GET /api/v1/users mengembalikan 422 Problem Details saat %s", async (_label, url) => {
    const req = new Request(url);
    const res = await GET(req);
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(json.status).toBe(422);
  });

  it("POST /api/v1/users mengembalikan 201, header Location, dan memanggil revalidateTag", async () => {
    const req = new Request("http://localhost:3000/api/v1/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "pengguna_baru",
        password: "PasswordKuat123",
        displayName: "Pengguna Baru",
        notifications: false,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(res.headers.get("location")).toMatch(
      /^\/api\/v1\/users\/[a-zA-Z0-9_-]+$/
    );
    expect(json.data.username).toBe("pengguna_baru");
    expect(json.data.passwordHash).toBeUndefined();
    expect(revalidateTag).toHaveBeenCalledWith("users", "max");
  });

  it.each([
    {
      kasus: "JSON rusak",
      body: "{bad json",
      expectedStatus: 400,
    },
    {
      kasus: "field wajib kosong",
      body: JSON.stringify({ username: "", password: "" }),
      expectedStatus: 422,
    },
    {
      kasus: "nilai format tidak valid",
      body: JSON.stringify({ username: "ab!", password: "123" }),
      expectedStatus: 422,
    },
    {
      kasus: "username duplikat",
      body: JSON.stringify({ username: "user_uji_1", password: "Password123!" }),
      expectedStatus: 409,
    },
  ])(
    "POST /api/v1/users mengembalikan $expectedStatus Problem Details untuk $kasus tanpa revalidateTag",
    async ({ body, expectedStatus }) => {
      const req = new Request("http://localhost:3000/api/v1/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });

      const res = await POST(req);
      const json = await res.json();

      expect(res.status).toBe(expectedStatus);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json"
      );
      expect(json.status).toBe(expectedStatus);
      expect(revalidateTag).not.toHaveBeenCalled();
    }
  );
});
