import { NextResponse } from "next/server";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import {
  adalahHostPrivat,
  periksaDomainEksternal,
} from "@/lib/eksternal/reputasi-url";
import { catatKejadian } from "@/lib/log-keamanan";
import {
  internalServerProblem,
  parseJsonBody,
  problemResponse,
  unauthorizedProblem,
  validationProblem,
} from "@/lib/api/problem-details";

const checkUrlBodySchema = z.strictObject({
  url: z
    .string()
    .trim()
    .min(1, "URL wajib diisi.")
    .max(2048, "URL maksimal 2048 karakter.")
    .url("Format URL tidak valid. Sertakan protokol https:// atau http://.")
    .refine(
      (val) => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === "https:" || parsed.protocol === "http:";
        } catch {
          return false;
        }
      },
      { message: "Protokol URL harus http:// atau https://." }
    )
    .refine(
      (val) => {
        try {
          return !adalahHostPrivat(new URL(val).hostname);
        } catch {
          return false;
        }
      },
      { message: "Host lokal atau alamat jaringan privat tidak diizinkan." }
    ),
});

/**
 * POST /api/v1/check-url
 * Memeriksa indikator keamanan URL dan memverifikasi status DNS/DNSSEC domain
 * melalui layanan eksternal Cloudflare DoH.
 * - Tanpa sesi -> 401 Unauthorized (RFC 9457)
 * - Body bukan JSON -> 400 Bad Request
 * - URL tidak valid / host privat (SSRF) -> 422 Unprocessable Content
 * - Layanan eksternal tidak dapat dihubungi -> 503 Service Unavailable (RFC 9457)
 * - Berhasil -> 200 OK (Cache-Control: no-store)
 */
export async function POST(request: Request) {
  const instance = "/api/v1/check-url";

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      catatKejadian("autentikasi_gagal", {
        userId: null,
        rute: `POST ${instance}`,
        alasan: "Permintaan cek URL tanpa sesi valid",
      });
      return unauthorizedProblem(
        "Autentikasi diperlukan untuk memeriksa keamanan URL.",
        instance
      );
    }

    const parsedJson = await parseJsonBody(request, instance);
    if (!parsedJson.ok) {
      return parsedJson.response;
    }

    const parsedBody = checkUrlBodySchema.safeParse(parsedJson.data);
    if (!parsedBody.success) {
      return validationProblem(parsedBody.error, instance);
    }

    const parsedUrl = new URL(parsedBody.data.url);
    const hostname = parsedUrl.hostname.toLowerCase();

    const verifikasiDomain = await periksaDomainEksternal(hostname);
    if (!verifikasiDomain) {
      return problemResponse({
        type: "https://veylora.local/problems/service-unavailable",
        title: "Service Unavailable",
        status: 503,
        detail:
          "Layanan verifikasi domain eksternal belum dapat dihubungi. Coba lagi beberapa saat.",
        instance,
      });
    }

    const alasan: string[] = [];
    if (parsedUrl.protocol !== "https:") {
      alasan.push("URL tidak menggunakan protokol HTTPS.");
    }
    if (parsedUrl.username || parsedUrl.password) {
      alasan.push("URL mengandung informasi kredensial.");
    }
    if (hostname.startsWith("xn--") || hostname.includes(".xn--")) {
      alasan.push("Domain menggunakan format Punycode.");
    }
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
      alasan.push("URL menggunakan alamat IP secara langsung.");
    }
    if (
      hostname.includes("login") ||
      hostname.includes("verify") ||
      hostname.includes("account")
    ) {
      alasan.push(
        "Nama domain mengandung kata yang sering dipakai pada halaman autentikasi."
      );
    }
    if (verifikasiDomain.statusDns === "TIDAK_DITEMUKAN") {
      alasan.push("Domain tidak ditemukan pada resolusi DNS publik (NXDOMAIN).");
    }

    const status = alasan.length > 0 ? "Mencurigakan" : "Perlu Diperiksa";

    return NextResponse.json(
      {
        data: {
          url: parsedUrl.href,
          domain: hostname,
          status,
          alasan:
            alasan.length > 0
              ? alasan
              : [
                  "Domain aktif pada DNS publik dan tidak ditemukan indikator sederhana.",
                  "Hasil ini bukan jaminan mutlak bebas phishing; tetap waspada.",
                ],
          verifikasiDomain,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(`POST ${instance} error:`, error);
    return internalServerProblem("Gagal memeriksa keamanan URL.", instance);
  }
}
