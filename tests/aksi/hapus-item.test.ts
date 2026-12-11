import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import prisma from "@/lib/prisma";
import { hapusItem } from "@/app/dasbor/actions";
import { siapkanDataKepemilikan } from "@/tests/data-uji";

describe("Server Action hapusItem — isolasi kepemilikan", () => {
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

  it("menolak permintaan tanpa sesi (null) dan mempertahankan baris di DB", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const fd = new FormData();
    fd.set("id", itemAId);
    const hasil = await hapusItem(fd);

    expect(hasil.status).toBe("unauthenticated");
    expect(await prisma.vaultItem.count()).toBe(1);
  });

  it("menolak percobaan IDOR oleh pengguna lain (B) dan mempertahankan baris di DB", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: userBId });

    const fd = new FormData();
    fd.set("id", itemAId);
    const hasil = await hapusItem(fd);

    expect(hasil.status).toBe("not_found");
    expect(await prisma.vaultItem.count()).toBe(1);
  });

  it("mengizinkan pemilik sah (A) menghapus item sehingga baris tersisa 0", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: userAId });

    const fd = new FormData();
    fd.set("id", itemAId);
    const hasil = await hapusItem(fd);

    expect(hasil.status).toBe("ok");
    expect(await prisma.vaultItem.count()).toBe(0);
  });
});
