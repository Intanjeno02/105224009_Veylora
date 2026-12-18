import "server-only";

export type JenisKejadianKeamanan =
  | "akses_ditolak"
  | "autentikasi_gagal"
  | "input_tidak_valid";

export type DetailKejadianKeamanan = {
  userId?: string | null;
  itemId?: string | number;
  rute: string;
  alasan?: string;
};

/**
 * Mencatat kejadian keamanan secara terstruktur ke log server.
 * Hanya mencatat metadata non-sensitif (tidak pernah mencatat kata sandi, token, atau cookie).
 */
export function catatKejadian(
  jenis: JenisKejadianKeamanan,
  detail: DetailKejadianKeamanan
): void {
  const entri = {
    waktu: new Date().toISOString(),
    jenis,
    userId: detail.userId ?? "tamu",
    itemId: detail.itemId,
    rute: detail.rute,
    alasan: detail.alasan,
  };

  console.warn("[KEAMANAN]", JSON.stringify(entri));
}
