import { describe, it, expect } from "vitest";
import {
  bolehAkses,
  type AksiSumberDaya,
  type PeranAkses,
} from "@/lib/otorisasi";

describe("Unit Test Matriks Otorisasi Veylora (bolehAkses)", () => {
  const matriks: Array<{
    peran: PeranAkses;
    aksi: AksiSumberDaya;
    adalahPemilik: boolean;
    harapan: boolean;
  }> = [
    // Baris TAMU (semua false)
    { peran: "TAMU", aksi: "item:buat", adalahPemilik: false, harapan: false },
    { peran: "TAMU", aksi: "item:baca_milik", adalahPemilik: false, harapan: false },
    { peran: "TAMU", aksi: "audit:ringkasan", adalahPemilik: false, harapan: false },
    { peran: "TAMU", aksi: "kripto:rotasi", adalahPemilik: false, harapan: false },
    { peran: "TAMU", aksi: "url:cek", adalahPemilik: false, harapan: false },

    // Baris USER (pemilik sah vs bukan pemilik vs fitur AUDITOR)
    { peran: "USER", aksi: "item:buat", adalahPemilik: true, harapan: true },
    { peran: "USER", aksi: "item:baca_milik", adalahPemilik: true, harapan: true },
    { peran: "USER", aksi: "item:ubah_milik", adalahPemilik: true, harapan: true },
    { peran: "USER", aksi: "item:hapus_milik", adalahPemilik: true, harapan: true },
    { peran: "USER", aksi: "item:ubah_milik", adalahPemilik: false, harapan: false },
    { peran: "USER", aksi: "item:akses_orang_lain", adalahPemilik: false, harapan: false },
    { peran: "USER", aksi: "audit:ringkasan", adalahPemilik: false, harapan: false },
    { peran: "USER", aksi: "kripto:rotasi", adalahPemilik: false, harapan: false },
    { peran: "USER", aksi: "url:cek", adalahPemilik: false, harapan: true },

    // Baris AUDITOR (boleh audit & rotasi, TETAP false pada item milik orang lain)
    { peran: "AUDITOR", aksi: "audit:ringkasan", adalahPemilik: false, harapan: true },
    { peran: "AUDITOR", aksi: "kripto:rotasi", adalahPemilik: false, harapan: true },
    { peran: "AUDITOR", aksi: "item:baca_milik", adalahPemilik: true, harapan: true },
    { peran: "AUDITOR", aksi: "item:hapus_milik", adalahPemilik: false, harapan: false },
    { peran: "AUDITOR", aksi: "item:akses_orang_lain", adalahPemilik: false, harapan: false },
  ];

  it.each(matriks)(
    "$peran melakukan $aksi (pemilik=$adalahPemilik) -> $harapan",
    ({ peran, aksi, adalahPemilik, harapan }) => {
      expect(bolehAkses(peran, aksi, adalahPemilik)).toBe(harapan);
    }
  );
});
