import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/layanan/item", () => ({
  buatItemMilik: vi.fn(),
  hapusItemMilik: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

import { revalidatePath, revalidateTag } from "next/cache";
import { ambilSesi } from "@/lib/dal";
import { buatItemMilik } from "@/lib/layanan/item";
import { buatItem } from "@/app/dasbor/actions";

describe("Unit Test Server Action buatItem (app/dasbor/actions.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak permintaan tanpa sesi dan tidak memanggil DAL buatItemMilik", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const fd = new FormData();
    fd.set("name", "GitHub");
    fd.set("username", "ani_dev");
    fd.set("url", "https://github.com");
    fd.set("category", "Pengembangan");

    const hasil = await buatItem({}, fd);

    expect(hasil.status).toBe("unauthenticated");
    expect(buatItemMilik).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("mengambil pemilik dari sesi aktif (u-ani) walaupun formulir mengirim pemilikId palsu (u-budi)", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-ani", role: "USER" });
    vi.mocked(buatItemMilik).mockResolvedValueOnce({
      id: "item-baru-1",
      name: "GitHub",
      username: "ani_dev",
      email: null,
      url: "https://github.com",
      category: "Pengembangan",
      pemilikId: "u-ani",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const fd = new FormData();
    fd.set("name", "GitHub");
    fd.set("username", "ani_dev");
    fd.set("url", "https://github.com");
    fd.set("category", "Pengembangan");
    // Injeksi pemilikId palsu dari formulir klien
    fd.set("pemilikId", "u-budi");

    const hasil = await buatItem({}, fd);

    expect(hasil.status).toBe("ok");
    expect(buatItemMilik).toHaveBeenCalledWith(
      { id: "u-ani", role: "USER" },
      {
        name: "GitHub",
        username: "ani_dev",
        email: "",
        url: "https://github.com",
        category: "Pengembangan",
      }
    );
    expect(revalidatePath).toHaveBeenCalledWith("/dasbor");
    expect(revalidateTag).toHaveBeenCalledWith("items", "max");
  });
});
