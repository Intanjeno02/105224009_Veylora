import { NextResponse } from "next/server";
import { z } from "zod";
import { ambilSesi, memilikiPeran } from "@/lib/dal";
import {
  rotasiKunciNormal,
  tanganiKompromiKunci,
} from "@/lib/kripto/manajemen-kunci";
import {
  forbiddenProblem,
  internalServerProblem,
  notFoundProblem,
  parseJsonBody,
  unauthorizedProblem,
  validationProblem,
} from "@/lib/api/problem-details";

const rotasiBodySchema = z.discriminatedUnion("aksi", [
  z.strictObject({
    aksi: z.literal("ROTASI_NORMAL"),
  }),
  z.strictObject({
    aksi: z.literal("CABUT_KOMPROMI"),
    keyId: z.string().trim().min(1, "keyId wajib diisi."),
    alasan: z
      .string()
      .trim()
      .min(3, "Alasan pencabutan wajib diisi minimal 3 karakter.")
      .max(200),
  }),
]);

/**
 * POST /api/v1/kripto/rotasi
 * Pengelolaan siklus hidup kunci Ed25519 (rotasi normal & pencabutan darurat kompromi).
 * Hanya dapat diakses oleh peran AUDITOR (401 tamu, 403 USER).
 */
export async function POST(request: Request) {
  const instance = "/api/v1/kripto/rotasi";

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return unauthorizedProblem(
        "Autentikasi diperlukan untuk mengelola siklus hidup kunci.",
        instance
      );
    }

    if (!memilikiPeran(pengguna, ["AUDITOR"])) {
      return forbiddenProblem(
        "Akses ditolak. Pengelolaan rotasi dan pencabutan kunci hanya untuk peran AUDITOR.",
        instance
      );
    }

    const parsedJson = await parseJsonBody(request, instance);
    if (!parsedJson.ok) {
      return parsedJson.response;
    }

    const parsedBody = rotasiBodySchema.safeParse(parsedJson.data);
    if (!parsedBody.success) {
      return validationProblem(parsedBody.error, instance);
    }

    if (parsedBody.data.aksi === "ROTASI_NORMAL") {
      const hasil = rotasiKunciNormal(pengguna.id);
      return NextResponse.json(
        { data: hasil },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const hasilKompromi = tanganiKompromiKunci(
      parsedBody.data.keyId,
      parsedBody.data.alasan,
      pengguna.id
    );

    if (!hasilKompromi) {
      return notFoundProblem("Kunci dengan keyId tersebut tidak ditemukan.", instance);
    }

    return NextResponse.json(
      { data: hasilKompromi },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error(`POST ${instance} error:`, error);
    return internalServerProblem("Gagal memproses manajemen kunci.", instance);
  }
}
