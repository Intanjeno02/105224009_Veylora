import { describe, it, expect } from "vitest";
import { skemaBuatItem } from "@/lib/skema-item";

describe("Unit Test Skema Zod VaultItem (skemaBuatItem)", () => {
  const baseValid = {
    name: "GitHub",
    username: "ani_dev",
    email: "ani@uji.local",
    url: "https://github.com",
    category: "Pengembangan",
  };

  it.each([
    {
      nama: "data sah lengkap",
      input: baseValid,
      valid: true,
    },
    {
      nama: "nilai batas bawah tepat 3 karakter (setelah trim)",
      input: { ...baseValid, name: "  Abc  " },
      valid: true,
    },
    {
      nama: "nilai batas bawah 2 karakter (ditolak)",
      input: { ...baseValid, name: "Ab" },
      valid: false,
    },
    {
      nama: "nama layanan hanya spasi (ditolak karena trim sebelum min)",
      input: { ...baseValid, name: "     " },
      valid: false,
    },
    {
      nama: "kategori di luar pilihan enum (ditolak)",
      input: { ...baseValid, category: "RahasiaNegara" },
      valid: false,
    },
    {
      nama: "field tambahan pemilikId (ditolak oleh z.strictObject)",
      input: { ...baseValid, pemilikId: "u-orang-lain" },
      valid: false,
    },
  ])("$nama -> valid=$valid", ({ input, valid }) => {
    const hasil = skemaBuatItem.safeParse(input);
    expect(hasil.success).toBe(valid);
  });
});
