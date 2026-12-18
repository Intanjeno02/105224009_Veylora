import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import prisma from "@/lib/prisma";

/**
 * Konfigurasi Better Auth 1.x untuk Veylora (v0.3)
 * dengan RBAC 2 peran (USER & AUDITOR, tanpa bypass kepemilikan brankas)
 * serta penyesuaian standar NIST SP 800-63B:
 * - Panjang password minimal 8 hingga 128 karakter tanpa pemotongan (scrypt KDF bawaan).
 * - Sesi stateful tersimpan di PostgreSQL (dapat dicabut saat logout).
 * - Field role bersifat server-managed (input: false) sehingga tidak dapat diinjeksi dari klien.
 * - Rate limiting aktif untuk mitigasi brute-force / online guessing.
 */
export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "USER",
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 10,
  },
  plugins: [nextCookies()],
});
