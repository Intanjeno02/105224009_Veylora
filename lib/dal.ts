import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export type PeranPengguna = "USER" | "AUDITOR";

export type PenggunaSesi = {
  id: string;
  role?: PeranPengguna;
};

function normalisasiPeran(raw: unknown): PeranPengguna {
  return raw === "AUDITOR" ? "AUDITOR" : "USER";
}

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

  const rawRole = (sesi.user as { role?: unknown }).role;

  return {
    id: sesi.user.id,
    role: normalisasiPeran(rawRole),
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

/**
 * Memeriksa apakah pengguna sesi memiliki salah satu peran yang diizinkan.
 */
export function memilikiPeran(
  pengguna: PenggunaSesi | null,
  peranDiizinkan: PeranPengguna[]
): boolean {
  if (!pengguna) return false;
  const role = pengguna.role ?? "USER";
  return peranDiizinkan.includes(role);
}
