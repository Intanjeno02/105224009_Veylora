"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import { buatItemMilik, hapusItemMilik } from "@/lib/layanan/item";
import { skemaBuatItem } from "@/lib/skema-item";

export type HapusItemResult = {
  status: "ok" | "unauthenticated" | "not_found" | "invalid";
  message?: string;
};

export type BuatItemState = {
  status?: "ok" | "unauthenticated" | "invalid";
  message?: string;
  id?: string;
};

const idSchema = z.string().trim().min(1).max(100);

/**
 * Server Action untuk membuat satu VaultItem baru milik pengguna aktif.
 * Pemilik selalu diambil dari sesi server (ambilSesi()), bukan dari FormData.
 */
export async function buatItem(
  _prevState: BuatItemState,
  formData: FormData
): Promise<BuatItemState> {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return {
      status: "unauthenticated",
      message: "Silakan masuk terlebih dahulu.",
    };
  }

  const parsed = skemaBuatItem.safeParse({
    name: String(formData.get("name") ?? ""),
    username: String(formData.get("username") ?? ""),
    email: String(formData.get("email") ?? ""),
    url: String(formData.get("url") ?? ""),
    category: String(formData.get("category") ?? "Lainnya"),
  });

  if (!parsed.success) {
    return {
      status: "invalid",
      message: parsed.error.issues[0]?.message ?? "Data item tidak valid.",
    };
  }

  const created = await buatItemMilik(pengguna, {
    name: parsed.data.name,
    username: parsed.data.username,
    email: parsed.data.email ?? "",
    url: parsed.data.url,
    category: parsed.data.category,
  });

  revalidatePath("/dasbor");
  revalidateTag("items", "max");
  return { status: "ok", id: created.id, message: "Item berhasil ditambahkan." };
}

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
