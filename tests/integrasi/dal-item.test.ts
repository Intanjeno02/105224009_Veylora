import { describe, it, expect, beforeEach } from "vitest";
import { bersihkanDb, buatAkunUji, buatItemUji } from "@/tests/fixture";
import {
  ambilItemMilik,
  daftarItemMilik,
  hapusItemMilik,
} from "@/lib/layanan/item";
import prisma from "@/lib/prisma";

describe("Integration Test DAL VaultItem pada basis data _uji", () => {
  let pengguna1Id = "";
  let pengguna2Id = "";
  let item1Id = "";
  let item2Id = "";

  beforeEach(async () => {
    await bersihkanDb();
    const u1 = await buatAkunUji({
      name: "Pengguna Satu",
      email: "pengguna1@uji.local",
      role: "USER",
    });
    const u2 = await buatAkunUji({
      name: "Pengguna Dua",
      email: "pengguna2@uji.local",
      role: "USER",
    });
    pengguna1Id = u1.id;
    pengguna2Id = u2.id;

    const i1 = await buatItemUji({
      name: "GitHub Pengguna 1",
      username: "p1_dev",
      url: "https://github.com",
      category: "Pengembangan",
      pemilikId: pengguna1Id,
    });
    const i2 = await buatItemUji({
      name: "Email Pengguna 2",
      username: "p2_mail",
      url: "https://mail.uji.local",
      category: "Email",
      pemilikId: pengguna2Id,
    });
    item1Id = i1.id;
    item2Id = i2.id;
  });

  it("daftarItemMilik hanya mengembalikan item milik pemanggil", async () => {
    const daftar1 = await daftarItemMilik({ id: pengguna1Id, role: "USER" });
    expect(daftar1.map((i) => i.id)).toEqual([item1Id]);
    expect(daftar1[0].name).toBe("GitHub Pengguna 1");
  });

  it("ambilItemMilik mengembalikan null saat pengguna1 mencoba mengambil item milik pengguna2", async () => {
    const hasil = await ambilItemMilik(
      { id: pengguna1Id, role: "USER" },
      item2Id
    );
    expect(hasil).toBeNull();
  });

  it("hapusItemMilik oleh pengguna1 terhadap item milik pengguna2 mengembalikan false dan tidak menghapus apa pun", async () => {
    const terhapus = await hapusItemMilik(
      { id: pengguna1Id, role: "USER" },
      item2Id
    );
    expect(terhapus).toBe(false);
    expect(await prisma.vaultItem.count({ where: { id: item2Id } })).toBe(1);
  });
});
