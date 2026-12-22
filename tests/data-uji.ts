import prisma from "@/lib/prisma";

/**
 * Helper khusus basis data uji (produk_test) untuk menyiapkan dua pengguna sintetis
 * A (pemilik item) dan B (pengguna lain untuk skenario IDOR).
 */
export async function siapkanDataKepemilikan() {
  if (
    !process.env.DATABASE_URL?.includes("produk_test") &&
    !process.env.DATABASE_URL?.includes("_uji")
  ) {
    throw new Error(
      "siapkanDataKepemilikan hanya boleh dijalankan di basis data uji (produk_test / *_uji)."
    );
  }

  await prisma.vaultItem.deleteMany();
  await prisma.user.deleteMany();

  const userA = await prisma.user.create({
    data: {
      username: "uji_a",
      name: "Pengguna Uji A",
      email: "uji-a@contoh.test",
      passwordHash: "$2b$12$dummyhashforunittest0000000000000000000000000000000",
    },
  });

  const userB = await prisma.user.create({
    data: {
      username: "uji_b",
      name: "Pengguna Uji B",
      email: "uji-b@contoh.test",
      passwordHash: "$2b$12$dummyhashforunittest0000000000000000000000000000000",
    },
  });

  const itemA = await prisma.vaultItem.create({
    data: {
      name: "Akun Bank A",
      username: "rekening_a",
      email: "uji-a@contoh.test",
      url: "https://bank.contoh.test",
      category: "Keuangan",
      pemilikId: userA.id,
    },
  });

  return { userA, userB, itemA };
}
