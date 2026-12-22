import { describe, it, expect } from "vitest";
import { checkUrlSchema } from "@/lib/schemas/check-url-schema";

describe("Skema Zod checkUrlSchema", () => {
  it.each([
    {
      nama: "URL HTTPS valid diterima",
      input: "https://example.com/login",
      harusSah: true,
    },
    {
      nama: "URL HTTP dengan spasi tepi diterima setelah trim",
      input: "  http://sub.domain.id/path  ",
      harusSah: true,
    },
    {
      nama: "string kosong ditolak",
      input: "   ",
      harusSah: false,
    },
    {
      nama: "URL lebih dari 2048 karakter ditolak",
      input: `https://example.com/${"a".repeat(2040)}`,
      harusSah: false,
    },
    {
      nama: "format bukan URL ditolak",
      input: "bukan-url-sama-sekali",
      harusSah: false,
    },
    {
      nama: "protokol javascript: ditolak",
      input: "javascript:alert(1)",
      harusSah: false,
    },
    {
      nama: "hostname tanpa titik (localhost) ditolak",
      input: "http://localhost:3000",
      harusSah: false,
    },
    {
      nama: "URL berisi kredensial username:password ditolak",
      input: "https://admin:rahasia@example.com/panel",
      harusSah: false,
    },
  ])("$nama", ({ input, harusSah }) => {
    const hasil = checkUrlSchema.safeParse(input);
    expect(hasil.success).toBe(harusSah);
  });
});
