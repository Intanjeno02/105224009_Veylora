import prisma from "@/lib/prisma";
import { auth } from "@/lib/auth";

function pastikanDbUji() {
  const dbUrl = process.env.DATABASE_URL ?? "";
  let dbName = "";
  try {
    dbName = new URL(dbUrl).pathname.replace(/^\/+/, "");
  } catch {
    dbName = "";
  }
  if (!dbName.includes("_uji")) {
    throw new Error(
      `PENJAGA FIXTURE AKTIF: Menolak menghapus/menulis data karena nama DB "${dbName}" tidak memuat "_uji".`
    );
  }
}

export async function bersihkanDb() {
  pastikanDbUji();
  await prisma.vaultItem.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.userSettings.deleteMany();
  await prisma.user.deleteMany();
}

export async function buatAkunUji(opsi: {
  name: string;
  email: string;
  role?: "USER" | "AUDITOR";
}) {
  pastikanDbUji();
  const password = process.env.SANDI_UJI || "SandiUji-Veylora-2026!";

  const created = await auth.api.signUpEmail({
    body: {
      name: opsi.name,
      email: opsi.email,
      password,
    },
  });

  if (!created?.user?.id) {
    throw new Error(`Gagal membuat akun uji untuk ${opsi.email}`);
  }

  const user = await prisma.user.update({
    where: { id: created.user.id },
    data: {
      role: opsi.role ?? "USER",
    },
    select: { id: true, name: true, email: true, role: true },
  });

  return user;
}

export async function buatItemUji(opsi: {
  id?: string;
  name: string;
  username: string;
  url: string;
  category?: string;
  pemilikId: string;
}) {
  pastikanDbUji();
  return prisma.vaultItem.create({
    data: {
      ...(opsi.id ? { id: opsi.id } : {}),
      name: opsi.name,
      username: opsi.username,
      url: opsi.url,
      category: opsi.category ?? "Pengembangan",
      pemilikId: opsi.pemilikId,
    },
  });
}
