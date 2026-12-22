import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockSignUpEmail, mockSignInEmail, mockSignOut, mockRedirect, mockIsAPIError } =
  vi.hoisted(() => ({
    mockSignUpEmail: vi.fn(),
    mockSignInEmail: vi.fn(),
    mockSignOut: vi.fn(),
    mockRedirect: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    }),
    mockIsAPIError: vi.fn(),
  }));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

vi.mock("better-auth/api", () => ({
  isAPIError: mockIsAPIError,
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      signUpEmail: mockSignUpEmail,
      signInEmail: mockSignInEmail,
      signOut: mockSignOut,
    },
  },
}));

import { daftar, masuk, keluar } from "@/app/(auth)/actions";

describe("Server Action Autentikasi (daftar, masuk, keluar)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("daftar menolak kata sandi kurang dari 8 karakter tanpa memanggil signUpEmail", async () => {
    const fd = new FormData();
    fd.set("name", "Ani");
    fd.set("email", "ani@uji.local");
    fd.set("password", "pendek");

    const res = await daftar({}, fd);
    expect(res).toEqual({ error: "Kata sandi minimal 8 karakter." });
    expect(mockSignUpEmail).not.toHaveBeenCalled();
  });

  it("daftar mengembalikan pesan netral saat Better Auth melempar APIError", async () => {
    mockSignUpEmail.mockRejectedValue(new Error("Email exists"));
    mockIsAPIError.mockReturnValue(true);

    const fd = new FormData();
    fd.set("name", "Ani");
    fd.set("email", "ani@uji.local");
    fd.set("password", "SandiKuat-2026!");

    const res = await daftar({}, fd);
    expect(res).toEqual({ error: "Pendaftaran gagal. Gunakan email lain." });
  });

  it("daftar mengalihkan ke /dasbor saat berhasil", async () => {
    mockSignUpEmail.mockResolvedValue({ user: { id: "u-1" } });

    const fd = new FormData();
    fd.set("name", "Ani");
    fd.set("email", "ani@uji.local");
    fd.set("password", "SandiKuat-2026!");

    await expect(daftar({}, fd)).rejects.toThrow("NEXT_REDIRECT:/dasbor");
  });

  it("masuk mengembalikan pesan netral saat format invalid maupun APIError", async () => {
    const fdInvalid = new FormData();
    fdInvalid.set("email", "bukan-email");
    fdInvalid.set("password", "x");

    expect(await masuk({}, fdInvalid)).toEqual({
      error: "Email atau kata sandi salah.",
    });

    mockSignInEmail.mockRejectedValue(new Error("Invalid credentials"));
    mockIsAPIError.mockReturnValue(true);

    const fdSalah = new FormData();
    fdSalah.set("email", "ani@uji.local");
    fdSalah.set("password", "SandiSalah-2026!");

    expect(await masuk({}, fdSalah)).toEqual({
      error: "Email atau kata sandi salah.",
    });
  });

  it("masuk mengalihkan ke /dasbor saat kredensial valid", async () => {
    mockSignInEmail.mockResolvedValue({ user: { id: "u-1" } });

    const fd = new FormData();
    fd.set("email", "ani@uji.local");
    fd.set("password", "SandiKuat-2026!");

    await expect(masuk({}, fd)).rejects.toThrow("NEXT_REDIRECT:/dasbor");
  });

  it("keluar memanggil signOut lalu mengalihkan ke /masuk", async () => {
    mockSignOut.mockResolvedValue({ success: true });

    await expect(keluar()).rejects.toThrow("NEXT_REDIRECT:/masuk");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});
