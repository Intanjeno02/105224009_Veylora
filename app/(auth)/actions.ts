"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAPIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";

export type AuthActionState = {
  error?: string;
};

/**
 * Validasi pendaftaran sesuai NIST SP 800-63B:
 * - Kata sandi minimal 8 hingga 128 karakter tanpa pemotongan atau pemaksaan simbol kaku.
 * - Tidak melakukan trim() pada kata sandi agar frasa sandi dengan spasi tetap utuh.
 */
const daftarSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama wajib diisi.")
    .max(100, "Nama maksimal 100 karakter."),
  email: z.string().trim().email("Format email tidak valid."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
});

const masukSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

export async function daftar(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = daftarSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid.",
    };
  }

  try {
    await auth.api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (isAPIError(error)) {
      return { error: "Pendaftaran gagal. Gunakan email lain." };
    }
    throw error;
  }

  redirect("/dasbor");
}

export async function masuk(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = masukSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: "Email atau kata sandi salah." };
  }

  try {
    await auth.api.signInEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (isAPIError(error)) {
      return { error: "Email atau kata sandi salah." };
    }
    throw error;
  }

  redirect("/dasbor");
}

export async function keluar(): Promise<void> {
  await auth.api.signOut({
    headers: await headers(),
  });

  redirect("/masuk");
}
