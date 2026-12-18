import "server-only";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type JenisKejadianKeamanan =
  | "akses_ditolak"
  | "autentikasi_gagal"
  | "input_tidak_valid";

export type DetailKejadianKeamanan = {
  userId?: string | null;
  itemId?: string | number;
  rute: string;
  alasan?: string;
  sumberIp?: string;
  kodeStatus?: number;
};

export type EntriLogKeamanan = {
  waktu: string;
  jenis: JenisKejadianKeamanan;
  userId: string;
  itemId?: string | number;
  rute: string;
  alasan?: string;
  sumberIp?: string;
  kodeStatus?: number;
};

/**
 * Mencatat kejadian keamanan secara terstruktur dengan stempel waktu ISO-8601 UTC.
 * Hanya mencatat metadata non-sensitif (tidak pernah mencatat kata sandi, hash, token, atau cookie).
 * Jika SECURITY_LOG_FILE dikonfigurasi, log juga ditulis secara terpusat dalam format JSONL.
 */
export function catatKejadian(
  jenis: JenisKejadianKeamanan,
  detail: DetailKejadianKeamanan
): EntriLogKeamanan {
  const entri: EntriLogKeamanan = {
    waktu: new Date().toISOString(),
    jenis,
    userId: detail.userId ?? "tamu",
    ...(detail.itemId !== undefined ? { itemId: detail.itemId } : {}),
    rute: detail.rute,
    ...(detail.alasan ? { alasan: detail.alasan } : {}),
    ...(detail.sumberIp ? { sumberIp: detail.sumberIp } : {}),
    ...(detail.kodeStatus !== undefined
      ? { kodeStatus: detail.kodeStatus }
      : {}),
  };

  const line = JSON.stringify(entri);
  console.warn("[KEAMANAN]", line);

  const logFile = process.env.SECURITY_LOG_FILE;
  if (logFile) {
    try {
      mkdirSync(dirname(logFile), { recursive: true });
      appendFileSync(logFile, `${line}\n`, "utf8");
    } catch {
      // Kegagalan tulis berkas log tidak boleh menjatuhkan alur utama aplikasi
    }
  }

  return entri;
}
