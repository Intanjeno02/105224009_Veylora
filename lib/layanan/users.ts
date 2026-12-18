import { cacheLife, cacheTag } from "next/cache";
import prisma from "@/lib/prisma";

export type PublicUserItem = {
  id: string;
  username: string;
  createdAt: Date;
  settings: {
    displayName: string | null;
    notifications: boolean;
  } | null;
};

/**
 * Mengambil daftar pengguna publik dari PostgreSQL dengan Next.js Cache Components.
 * Menggunakan profil cacheLife("hours") dan tag "users" untuk revalidasi SWR.
 */
export async function daftarUsersPublik(): Promise<{
  items: PublicUserItem[];
  diambilPada: string;
}> {
  "use cache";
  cacheLife("hours");
  cacheTag("users");

  const items = await prisma.user.findMany({
    orderBy: { id: "asc" },
    select: {
      id: true,
      username: true,
      createdAt: true,
      settings: {
        select: {
          displayName: true,
          notifications: true,
        },
      },
    },
  });

  return {
    items,
    diambilPada: new Date().toISOString(),
  };
}
