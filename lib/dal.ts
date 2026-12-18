import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export type PenggunaSesi = {
  id: string;
};

/**
 * Data Access Layer (DAL): memverifikasi sesi Better Auth di sisi server
 * dengan memoization per-request melalui React cache().
 */
export const ambilSesi = cache(async (): Promise<PenggunaSesi | null> => {
  const sesi = await auth.api.getSession({
    headers: await headers(),
  });

  if (!sesi) {
    return null;
  }

  return {
    id: sesi.user.id,
  };
});

/**
 * Memastikan permintaan memiliki sesi valid; mengalihkan ke /masuk bila tidak ada sesi.
 */
export async function sesiWajib(): Promise<PenggunaSesi> {
  const pengguna = await ambilSesi();

  if (!pengguna) {
    redirect("/masuk");
  }

  return pengguna;
}
