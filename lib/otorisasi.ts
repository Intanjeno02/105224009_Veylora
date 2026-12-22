export type PeranAkses = "TAMU" | "USER" | "AUDITOR";

export type AksiSumberDaya =
  | "item:buat"
  | "item:baca_milik"
  | "item:ubah_milik"
  | "item:hapus_milik"
  | "item:akses_orang_lain"
  | "audit:ringkasan"
  | "kripto:rotasi"
  | "url:cek";

/**
 * Fungsi murni penentu izin berdasarkan matriks akses Veylora (2 peran: USER & AUDITOR + strict ownership).
 * - TAMU tidak memiliki izin pada resource privat.
 * - USER hanya boleh mengakses item miliknya sendiri dan cek URL.
 * - AUDITOR boleh membaca ringkasan audit & merotasi kunci, tetapi TETAP dilarang mengakses item milik orang lain.
 */
export function bolehAkses(
  peran: PeranAkses,
  aksi: AksiSumberDaya,
  adalahPemilik = false
): boolean {
  if (peran === "TAMU") {
    return false;
  }

  switch (aksi) {
    case "item:buat":
    case "url:cek":
      return peran === "USER" || peran === "AUDITOR";
    case "item:baca_milik":
    case "item:ubah_milik":
    case "item:hapus_milik":
      return (peran === "USER" || peran === "AUDITOR") && adalahPemilik;
    case "item:akses_orang_lain":
      return false;
    case "audit:ringkasan":
    case "kripto:rotasi":
      return peran === "AUDITOR";
  }
}
