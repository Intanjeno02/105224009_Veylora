"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import { hapusItemMilik } from "@/lib/layanan/item";

export type HapusItemResult = {
  status: "ok" | "unauthenticated" | "not_found" | "invalid";
  message?: string;
};

const idSchema = z.string().trim().min(1).max(100);

/**
 * Server Action untuk menghapus satu VaultItem milik pengguna aktif.
 * Memverifikasi sesi di server dan membatasi penghapusan pada pemilikId.
 */
export async function hapusItem(formData: FormData): Promise<HapusItemResult> {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return {
      status: "unauthenticated",
      message: "Silakan masuk terlebih dahulu.",
    };
  }

  const parsed = idSchema.safeParse(formData.get("id"));
  if (!parsed.success) {
    return {
      status: "invalid",
      message: "ID item tidak valid.",
    };
  }

  const terhapus = await hapusItemMilik(pengguna, parsed.data);
  if (!terhapus) {
    return {
      status: "not_found",
      message: "Item tidak ditemukan.",
    };
  }

  revalidatePath("/dasbor");
  return { status: "ok" };
}
