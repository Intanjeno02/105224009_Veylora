import "dotenv/config";
import { bersihkanDb, buatAkunUji, buatItemUji } from "../tests/fixture";
import prisma from "../lib/prisma";

async function main() {
  await bersihkanDb();

  const pengguna1 = await buatAkunUji({
    name: "Pengguna Satu",
    email: "pengguna1@uji.local",
    role: "USER",
  });
  const pengguna2 = await buatAkunUji({
    name: "Pengguna Dua",
    email: "pengguna2@uji.local",
    role: "USER",
  });
  await buatAkunUji({
    name: "Auditor Sistem",
    email: "auditor@uji.local",
    role: "AUDITOR",
  });

  await buatItemUji({
    id: "item-9001",
    name: "GitHub Pengguna 1",
    username: "p1_dev",
    url: "https://github.com",
    category: "Pengembangan",
    pemilikId: pengguna1.id,
  });

  await buatItemUji({
    id: "item-9002",
    name: "Rahasia Pengguna 2",
    username: "p2_secret",
    url: "https://privat.uji.local",
    category: "Keuangan",
    pemilikId: pengguna2.id,
  });

  console.log("Seed basis data uji selesai (pengguna1, pengguna2, auditor; item-9001, item-9002).");
}

main()
  .catch((err) => {
    console.error("Seed uji gagal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
