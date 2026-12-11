import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import prisma from "@/lib/prisma";
import { DELETE } from "@/app/api/v1/items/[id]/route";
import { siapkanDataKepemilikan } from "@/tests/data-uji";

describe("Isolasi akses DELETE /api/v1/items/[id]", () => {
  let userAId = "";
  let userBId = "";
  let itemAId = "";

  beforeEach(async () => {
    vi.clearAllMocks();
    const { userA, userB, itemA } = await siapkanDataKepemilikan();
    userAId = userA.id;
    userBId = userB.id;
    itemAId = itemA.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each([
    {
      skenario: "tanpa sesi (null)",
      actor: "guest" as const,
      expectedStatus: 401,
      expectedRemaining: 1,
    },
    {
      skenario: "pengguna lain / IDOR (B)",
      actor: "B" as const,
      expectedStatus: 404,
      expectedRemaining: 1,
    },
    {
      skenario: "pemilik sah (A)",
      actor: "A" as const,
      expectedStatus: 204,
      expectedRemaining: 0,
    },
  ])(
    "DELETE /api/v1/items/[id] untuk $skenario mengembalikan $expectedStatus",
    async ({ actor, expectedStatus, expectedRemaining }) => {
      if (actor === "guest") {
        vi.mocked(ambilSesi).mockResolvedValueOnce(null);
      } else if (actor === "B") {
        vi.mocked(ambilSesi).mockResolvedValueOnce({ id: userBId });
      } else {
        vi.mocked(ambilSesi).mockResolvedValueOnce({ id: userAId });
      }

      const req = new Request(`http://localhost:3000/api/v1/items/${itemAId}`, {
        method: "DELETE",
      });
      const res = await DELETE(req, {
        params: Promise.resolve({ id: itemAId }),
      });

      expect(res.status).toBe(expectedStatus);
      if (expectedStatus !== 204) {
        expect(res.headers.get("content-type")).toContain(
          "application/problem+json"
        );
      } else {
        expect(await res.text()).toBe("");
      }

      const sisa = await prisma.vaultItem.count({ where: { id: itemAId } });
      expect(sisa).toBe(expectedRemaining);
    }
  );
});
