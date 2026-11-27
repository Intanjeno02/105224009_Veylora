import { z } from "zod";

/**
 * Validasi parameter path `id` untuk model User (String CUID pada Prisma).
 */
export const userIdParamSchema = z
  .string()
  .trim()
  .min(1, "ID pengguna wajib diisi.")
  .max(100, "ID pengguna tidak valid.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Format ID pengguna tidak valid.");

/**
 * Validasi query string untuk GET /api/v1/users (paginasi & filter).
 */
export const listUsersQuerySchema = z.object({
  page: z.coerce
    .number({ message: "Parameter page harus berupa angka." })
    .int("Parameter page harus berupa bilangan bulat.")
    .min(1, "Parameter page minimal 1.")
    .default(1),
  limit: z.coerce
    .number({ message: "Parameter limit harus berupa angka." })
    .int("Parameter limit harus berupa bilangan bulat.")
    .min(1, "Parameter limit minimal 1.")
    .max(50, "Parameter limit maksimal 50.")
    .default(10),
  search: z
    .string()
    .trim()
    .max(100, "Kata kunci pencarian maksimal 100 karakter.")
    .optional(),
  notifications: z.stringbool().optional(),
});

/**
 * Validasi body POST /api/v1/users untuk membuat pengguna beserta pengaturannya.
 */
export const createUserSchema = z.object({
  username: z
    .string({ message: "Username wajib diisi." })
    .trim()
    .min(3, "Username minimal 3 karakter.")
    .max(30, "Username maksimal 30 karakter.")
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Username hanya boleh berisi huruf, angka, dan underscore."
    ),
  password: z
    .string({ message: "Password wajib diisi." })
    .min(8, "Password minimal 8 karakter.")
    .max(72, "Password maksimal 72 karakter."),
  displayName: z
    .string()
    .trim()
    .min(1, "Nama tampilan tidak boleh kosong jika disertakan.")
    .max(50, "Nama tampilan maksimal 50 karakter.")
    .optional(),
  notifications: z.boolean().optional().default(false),
});

/**
 * Validasi body PATCH /api/v1/users/[id] (minimal satu field harus diisi).
 */
export const updateUserSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, "Username minimal 3 karakter.")
      .max(30, "Username maksimal 30 karakter.")
      .regex(
        /^[a-zA-Z0-9_]+$/,
        "Username hanya boleh berisi huruf, angka, dan underscore."
      )
      .optional(),
    displayName: z
      .string()
      .trim()
      .max(50, "Nama tampilan maksimal 50 karakter.")
      .nullable()
      .optional(),
    notifications: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.username !== undefined ||
      data.displayName !== undefined ||
      data.notifications !== undefined,
    {
      message: "Minimal satu field harus diisi untuk pembaruan.",
    }
  );

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
