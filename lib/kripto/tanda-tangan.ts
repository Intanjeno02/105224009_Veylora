import "server-only";
import { createPublicKey, sign, verify } from "node:crypto";
import {
  cariKunciInternal,
  dapatkanKunciAktifInternal,
  hitungSidikJariPublik,
} from "@/lib/kripto/manajemen-kunci";

export type DokumenBertandaTangan = {
  version: "veylora-sig-v1";
  algorithm: "Ed25519";
  keyId: string;
  fingerprintSha256: string;
  issuedAt: string;
  pemilikId: string;
  payload: Record<string, unknown>;
  signatureBase64: string;
};

export type HasilVerifikasi =
  | {
      valid: true;
      keyId: string;
      fingerprintSha256: string;
      statusKunci: "ACTIVE" | "ROTATED";
    }
  | {
      valid: false;
      kode:
        | "FORMAT_TIDAK_VALID"
        | "KUNCI_TIDAK_DIKENAL"
        | "KUNCI_DICABUT_KOMPROMI"
        | "SIDIK_JARI_TIDAK_COCOK"
        | "TANDA_TANGAN_TIDAK_VALID";
      alasan: string;
    };

/**
 * Serialisasi JSON kanonik (mengurutkan key secara rekursif) agar urutan properti
 * objek tidak memengaruhi hasil penandatanganan maupun verifikasi.
 */
export function kanonisasiJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => kanonisasiJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  const entries = sortedKeys.map(
    (k) => `${JSON.stringify(k)}:${kanonisasiJson(obj[k])}`
  );
  return `{${entries.join(",")}}`;
}

function susunPesanKanonik(
  dokumen: Pick<
    DokumenBertandaTangan,
    "version" | "algorithm" | "keyId" | "fingerprintSha256" | "issuedAt" | "pemilikId" | "payload"
  >
): Buffer {
  const canonical = kanonisasiJson({
    version: dokumen.version,
    algorithm: dokumen.algorithm,
    keyId: dokumen.keyId,
    fingerprintSha256: dokumen.fingerprintSha256,
    issuedAt: dokumen.issuedAt,
    pemilikId: dokumen.pemilikId,
    payload: dokumen.payload,
  });
  return Buffer.from(canonical, "utf8");
}

/**
 * Menandatangani ekspor brankas / laporan keamanan milik pengguna menggunakan
 * kunci privat Ed25519 aktif (RFC 8032).
 */
export function tandaTanganiDokumen(
  payload: Record<string, unknown>,
  pemilikId: string
): DokumenBertandaTangan {
  const kunciAktif = dapatkanKunciAktifInternal();
  const issuedAt = new Date().toISOString();

  const headerDanIsi = {
    version: "veylora-sig-v1" as const,
    algorithm: "Ed25519" as const,
    keyId: kunciAktif.keyId,
    fingerprintSha256: kunciAktif.fingerprintSha256,
    issuedAt,
    pemilikId,
    payload,
  };

  const pesan = susunPesanKanonik(headerDanIsi);
  const signature = sign(null, pesan, kunciAktif.privateKey);

  return {
    ...headerDanIsi,
    signatureBase64: signature.toString("base64"),
  };
}

/**
 * Memverifikasi dokumen bertanda tangan secara gagal tertutup (fail-closed):
 * - Menolak format rusak, keyId tak dikenal, kunci REVOKED (kompromi),
 *   ketidakcocokan sidik jari SHA-256, kunci publik salah, dan tanda tangan/payload termodifikasi.
 */
export function verifikasiDokumen(
  dokumen: DokumenBertandaTangan,
  publicKeyPemOpsional?: string
): HasilVerifikasi {
  try {
    if (
      !dokumen ||
      dokumen.version !== "veylora-sig-v1" ||
      dokumen.algorithm !== "Ed25519" ||
      !dokumen.keyId ||
      !dokumen.signatureBase64 ||
      !dokumen.payload ||
      typeof dokumen.payload !== "object"
    ) {
      return {
        valid: false,
        kode: "FORMAT_TIDAK_VALID",
        alasan: "Struktur dokumen bertanda tangan tidak valid.",
      };
    }

    const entriKunci = cariKunciInternal(dokumen.keyId);
    if (!entriKunci) {
      return {
        valid: false,
        kode: "KUNCI_TIDAK_DIKENAL",
        alasan: "Identitas kunci publik tidak terdaftar pada registri tepercaya.",
      };
    }

    if (entriKunci.status === "REVOKED") {
      return {
        valid: false,
        kode: "KUNCI_DICABUT_KOMPROMI",
        alasan:
          "Kunci telah dicabut akibat kompromi. Dokumen ditolak secara fail-closed.",
      };
    }

    if (dokumen.fingerprintSha256 !== entriKunci.fingerprintSha256) {
      return {
        valid: false,
        kode: "SIDIK_JARI_TIDAK_COCOK",
        alasan: "Sidik jari SHA-256 kunci publik tidak cocok dengan registri.",
      };
    }

    let publicKeyToUse = entriKunci.publicKey;
    if (publicKeyPemOpsional) {
      const parsedExternalKey = createPublicKey(publicKeyPemOpsional);
      const externalFingerprint = hitungSidikJariPublik(parsedExternalKey);
      if (externalFingerprint !== entriKunci.fingerprintSha256) {
        return {
          valid: false,
          kode: "SIDIK_JARI_TIDAK_COCOK",
          alasan:
            "Kunci publik yang diberikan tidak cocok dengan sidik jari kunci resmi.",
        };
      }
      publicKeyToUse = parsedExternalKey;
    }

    const pesan = susunPesanKanonik(dokumen);
    const sigBuffer = Buffer.from(dokumen.signatureBase64, "base64");
    const isValid = verify(null, pesan, publicKeyToUse, sigBuffer);

    if (!isValid) {
      return {
        valid: false,
        kode: "TANDA_TANGAN_TIDAK_VALID",
        alasan:
          "Verifikasi tanda tangan Ed25519 gagal. Data atau tanda tangan telah berubah.",
      };
    }

    return {
      valid: true,
      keyId: entriKunci.keyId,
      fingerprintSha256: entriKunci.fingerprintSha256,
      statusKunci: entriKunci.status,
    };
  } catch {
    return {
      valid: false,
      kode: "TANDA_TANGAN_TIDAK_VALID",
      alasan: "Verifikasi gagal secara fail-closed karena kesalahan pemrosesan.",
    };
  }
}
