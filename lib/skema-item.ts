import { z } from "zod";

export const KATEGORI_VAULT_ITEM = [
  "Email",
  "Media Sosial",
  "Keuangan",
  "Pengembangan",
  "Lainnya",
] as const;

export type KategoriVaultItem = (typeof KATEGORI_VAULT_ITEM)[number];

/**
 * Skema validasi pembuatan VaultItem (z.strictObject).
 * - `.trim()` dijalankan sebelum `.min(3)` agar string hanya spasi ditolak.
 * - Field tambahan seperti `pemilikId` atau `role` ditolak secara ketat.
 */
export const skemaBuatItem = z.strictObject({
  name: z
    .string()
    .trim()
    .min(3, "Nama layanan minimal 3 karakter.")
    .max(100, "Nama layanan maksimal 100 karakter."),
  username: z
    .string()
    .trim()
    .min(1, "Username wajib diisi.")
    .max(100, "Username maksimal 100 karakter."),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid.")
    .optional()
    .or(z.literal("")),
  url: z
    .string()
    .trim()
    .url("Format URL tidak valid.")
    .max(2048, "URL maksimal 2048 karakter."),
  category: z.enum(KATEGORI_VAULT_ITEM, {
    error: "Kategori tidak termasuk pilihan yang valid.",
  }),
});

export type InputBuatItem = z.infer<typeof skemaBuatItem>;
