import { NextResponse } from "next/server";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import { tandaTanganiDokumen } from "@/lib/kripto/tanda-tangan";
import {
  internalServerProblem,
  parseJsonBody,
  unauthorizedProblem,
  validationProblem,
} from "@/lib/api/problem-details";

const signBodySchema = z.strictObject({
  payload: z.record(z.string(), z.unknown()).refine(
    (obj) => Object.keys(obj).length > 0,
    { message: "Payload yang akan ditandatangani tidak boleh kosong." }
  ),
});

/**
 * POST /api/v1/kripto/tanda-tangan
 * Menandatangani ekspor brankas atau laporan keamanan milik sesi aktif
 * menggunakan kunci privat Ed25519 di server.
 */
export async function POST(request: Request) {
  const instance = "/api/v1/kripto/tanda-tangan";

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return unauthorizedProblem(
        "Autentikasi diperlukan untuk menandatangani dokumen.",
        instance
      );
    }

    const parsedJson = await parseJsonBody(request, instance);
    if (!parsedJson.ok) {
      return parsedJson.response;
    }

    const parsedBody = signBodySchema.safeParse(parsedJson.data);
    if (!parsedBody.success) {
      return validationProblem(parsedBody.error, instance);
    }

    const dokumen = tandaTanganiDokumen(parsedBody.data.payload, pengguna.id);

    return NextResponse.json(
      { data: dokumen },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(`POST ${instance} error:`, error);
    return internalServerProblem("Gagal menandatangani dokumen.", instance);
  }
}
