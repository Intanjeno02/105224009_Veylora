import "server-only";
import {
  createHash,
  generateKeyPairSync,
  randomUUID,
  type KeyObject,
} from "node:crypto";
import { catatKejadian } from "@/lib/log-keamanan";

export type StatusKunci = "ACTIVE" | "ROTATED" | "REVOKED";

export type MetadataKunciPublik = {
  keyId: string;
  algorithm: "Ed25519";
  publicKeyPem: string;
  fingerprintSha256: string;
  status: StatusKunci;
  createdAt: string;
  rotatedAt?: string;
  revokedAt?: string;
  revokedReason?: string;
};

type EntriKunciInternal = MetadataKunciPublik & {
  publicKey: KeyObject;
  privateKey: KeyObject;
};

const registriKunci = new Map<string, EntriKunciInternal>();
let activeKeyId: string | null = null;

/**
 * Menghitung sidik jari SHA-256 deterministik atas kunci publik (format SPKI DER)
 * untuk memverifikasi keaslian kunci publik (public key pinning / fingerprint).
 */
export function hitungSidikJariPublik(publicKey: KeyObject): string {
  const der = publicKey.export({ type: "spki", format: "der" });
  const digest = createHash("sha256").update(der).digest("hex");
  return `sha256:${digest}`;
}

function buatPasanganKunciBaru(): EntriKunciInternal {
  // Menggunakan API resmi Node.js node:crypto (RFC 8032 Ed25519)
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey
    .export({ type: "spki", format: "pem" })
    .toString();
  const keyId = `veylora-ed25519-${randomUUID().slice(0, 8)}`;

  const entri: EntriKunciInternal = {
    keyId,
    algorithm: "Ed25519",
    publicKey,
    privateKey,
    publicKeyPem,
    fingerprintSha256: hitungSidikJariPublik(publicKey),
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  };

  registriKunci.set(keyId, entri);
  activeKeyId = keyId;
  return entri;
}

function keMetadataPublik(entri: EntriKunciInternal): MetadataKunciPublik {
  return {
    keyId: entri.keyId,
    algorithm: entri.algorithm,
    publicKeyPem: entri.publicKeyPem,
    fingerprintSha256: entri.fingerprintSha256,
    status: entri.status,
    createdAt: entri.createdAt,
    ...(entri.rotatedAt ? { rotatedAt: entri.rotatedAt } : {}),
    ...(entri.revokedAt ? { revokedAt: entri.revokedAt } : {}),
    ...(entri.revokedReason ? { revokedReason: entri.revokedReason } : {}),
  };
}

/**
 * Mengembalikan pasangan kunci Ed25519 aktif di sisi server.
 * Kunci privat tidak pernah diekspor keluar dari modul ini.
 */
export function dapatkanKunciAktifInternal(): EntriKunciInternal {
  if (activeKeyId) {
    const current = registriKunci.get(activeKeyId);
    if (current && current.status === "ACTIVE") {
      return current;
    }
  }
  return buatPasanganKunciBaru();
}

/**
 * Mengembalikan daftar metadata kunci publik (tanpa kunci privat) beserta sidik jari SHA-256.
 */
export function daftarKunciPublik(): MetadataKunciPublik[] {
  dapatkanKunciAktifInternal();
  return Array.from(registriKunci.values()).map(keMetadataPublik);
}

/**
 * Mencari entri kunci berdasarkan keyId untuk proses verifikasi tanda tangan.
 */
export function cariKunciInternal(
  keyId: string
): EntriKunciInternal | undefined {
  dapatkanKunciAktifInternal();
  return registriKunci.get(keyId);
}

/**
 * Rotasi kunci terjadwal/normal:
 * - Kunci aktif sebelumnya diubah statusnya menjadi ROTATED (tetap dapat memverifikasi dokumen historis).
 * - Pasangan kunci Ed25519 baru dibangkitkan sebagai ACTIVE.
 */
export function rotasiKunciNormal(
  userIdPelaku: string
): { kunciLama: MetadataKunciPublik; kunciBaru: MetadataKunciPublik } {
  const lama = dapatkanKunciAktifInternal();
  lama.status = "ROTATED";
  lama.rotatedAt = new Date().toISOString();

  const baru = buatPasanganKunciBaru();

  catatKejadian("akses_ditolak", {
    userId: userIdPelaku,
    rute: "KEY_LIFECYCLE/ROTATE",
    alasan: `Rotasi normal: ${lama.keyId} -> ${baru.keyId}`,
  });

  return {
    kunciLama: keMetadataPublik(lama),
    kunciBaru: keMetadataPublik(baru),
  };
}

/**
 * Penanganan kompromi kunci darurat (Key Compromise Handling):
 * - Mencabut kunci yang dikompromikan secara permanen (status: REVOKED).
 * - Seluruh verifikasi & penandatanganan memakai kunci REVOKED akan otomatis ditolak (fail-closed).
 * - Bila kunci yang dicabut sedang ACTIVE, segera membangkitkan kunci pengganti baru.
 */
export function tanganiKompromiKunci(
  keyId: string,
  alasan: string,
  userIdPelaku: string
): {
  kunciDicabut: MetadataKunciPublik;
  kunciPengganti: MetadataKunciPublik;
} | null {
  dapatkanKunciAktifInternal();
  const target = registriKunci.get(keyId);
  if (!target) {
    return null;
  }

  target.status = "REVOKED";
  target.revokedAt = new Date().toISOString();
  target.revokedReason = alasan;

  const pengganti =
    activeKeyId === keyId
      ? buatPasanganKunciBaru()
      : dapatkanKunciAktifInternal();

  catatKejadian("akses_ditolak", {
    userId: userIdPelaku,
    rute: "KEY_LIFECYCLE/COMPROMISE_REVOKE",
    alasan: `Kunci ${keyId} dicabut (${alasan}); kunci aktif baru: ${pengganti.keyId}`,
  });

  return {
    kunciDicabut: keMetadataPublik(target),
    kunciPengganti: keMetadataPublik(pengganti),
  };
}

/**
 * Hanya digunakan oleh suite pengujian otomatis untuk memulai dari registri bersih.
 */
export function resetRegistriKunciUntukUji(): void {
  registriKunci.clear();
  activeKeyId = null;
}
