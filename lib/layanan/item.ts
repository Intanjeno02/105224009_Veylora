import "server-only";
import type { PenggunaSesi } from "@/lib/dal";
import prisma from "@/lib/prisma";

export type BuatItemInput = {
  name: string;
  username: string;
  email?: string | null;
  url: string;
  category?: string;
  encryptedPassword?: string;
};

const vaultItemSafeSelect = {
  id: true,
  name: true,
  username: true,
  email: true,
  url: true,
  category: true,
  createdAt: true,
  updatedAt: true,
  pemilikId: true,
};

/**
 * Mengambil seluruh VaultItem yang hanya dimiliki oleh pengguna aktif (pemilikId: p.id).
 * Tidak ada peran admin yang dapat membaca data milik pengguna lain.
 */
export async function daftarItemMilik(p: PenggunaSesi) {
  return prisma.vaultItem.findMany({
    where: { pemilikId: p.id },
    select: vaultItemSafeSelect,
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Mengambil satu VaultItem berdasarkan id hanya jika dimiliki oleh pengguna aktif (pemilikId: p.id).
 * Mengembalikan null bila item tidak ada atau milik pengguna lain.
 */
export async function ambilItemMilik(p: PenggunaSesi, id: string) {
  return prisma.vaultItem.findFirst({
    where: {
      id,
      pemilikId: p.id,
    },
    select: vaultItemSafeSelect,
  });
}

/**
 * Pencarian aman VaultItem milik pengguna aktif menggunakan query builder Prisma
 * (terparameterisasi otomatis, bebas SQL Injection, dan terkunci pada pemilikId).
 */
export async function cariItemMilik(p: PenggunaSesi, q: string) {
  return prisma.vaultItem.findMany({
    where: {
      pemilikId: p.id,
      ...(q
        ? {
            name: {
              contains: q,
              mode: "insensitive",
            },
          }
        : {}),
    },
    select: vaultItemSafeSelect,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

/**
 * Menghapus satu VaultItem secara atomik hanya jika id dan pemilikId cocok dengan pengguna aktif.
 */
export async function hapusItemMilik(
  p: PenggunaSesi,
  id: string
): Promise<boolean> {
  const hasil = await prisma.vaultItem.deleteMany({
    where: {
      id,
      pemilikId: p.id,
    },
  });

  return hasil.count > 0;
}

/**
 * Membuat VaultItem baru yang langsung terikat ke pemilikId pengguna aktif.
 */
export async function buatItemMilik(p: PenggunaSesi, data: BuatItemInput) {
  return prisma.vaultItem.create({
    data: {
      name: data.name,
      username: data.username,
      email: data.email ?? null,
      url: data.url,
      category: data.category ?? "Lainnya",
      encryptedPassword: data.encryptedPassword ?? "",
      pemilikId: p.id,
    },
    select: vaultItemSafeSelect,
  });
}
