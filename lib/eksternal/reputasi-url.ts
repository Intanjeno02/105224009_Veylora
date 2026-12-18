import "server-only";
import { z } from "zod";

const dohResponseSchema = z.object({
  Status: z.number().int(),
  AD: z.boolean().optional(),
  Answer: z
    .array(
      z.object({
        name: z.string(),
        type: z.number(),
        data: z.string(),
      })
    )
    .optional(),
});

export type HasilVerifikasiDomain = {
  domain: string;
  statusDns: "AKTIF" | "TIDAK_DITEMUKAN" | "GALAT_DNS";
  kodeDns: number;
  dnssecValid: boolean;
  jumlahRecord: number;
  sumber: "Cloudflare DoH";
  diperiksaPada: string;
};

/**
 * Mencegah SSRF dengan menolak alamat loopback, link-local, dan jaringan privat.
 */
export function adalahHostPrivat(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }

  if (/^127\./.test(host) || /^10\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }

  if (/^192\.168\./.test(host)) {
    return true;
  }

  const match172 = /^172\.(\d{1,3})\./.exec(host);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }

  return false;
}

/**
 * Memverifikasi status DNS dan DNSSEC domain menggunakan layanan eksternal Cloudflare DNS-over-HTTPS.
 * Tidak melempar galat; mengembalikan null jika jaringan, status, atau format respons bermasalah.
 */
export async function periksaDomainEksternal(
  domain: string
): Promise<HasilVerifikasiDomain | null> {
  try {
    const baseUrl =
      process.env.URL_CHECK_API_URL ?? "https://cloudflare-dns.com/dns-query";
    const url = new URL(baseUrl);
    url.searchParams.set("name", domain);
    url.searchParams.set("type", "A");

    const res = await fetch(url, {
      headers: {
        Accept: "application/dns-json",
      },
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      console.warn("reputasi-url: status", res.status);
      return null;
    }

    const body: unknown = await res.json();
    const parsed = dohResponseSchema.safeParse(body);

    if (!parsed.success) {
      console.warn("reputasi-url: format respons berubah");
      return null;
    }

    const { Status, AD, Answer } = parsed.data;
    const statusDns: HasilVerifikasiDomain["statusDns"] =
      Status === 0 && (Answer?.length ?? 0) > 0
        ? "AKTIF"
        : Status === 3
          ? "TIDAK_DITEMUKAN"
          : "GALAT_DNS";

    return {
      domain,
      statusDns,
      kodeDns: Status,
      dnssecValid: Boolean(AD),
      jumlahRecord: Answer?.length ?? 0,
      sumber: "Cloudflare DoH",
      diperiksaPada: new Date().toISOString(),
    };
  } catch (error) {
    const namaGalat = error instanceof Error ? error.name : "UnknownError";
    console.warn("reputasi-url: gagal", namaGalat);
    return null;
  }
}
