import { NextResponse } from "next/server";
import { z } from "zod";
import {
  verifikasiDokumen,
  type DokumenBertandaTangan,
} from "@/lib/kripto/tanda-tangan";
import {
  internalServerProblem,
  parseJsonBody,
  problemResponse,
  validationProblem,
} from "@/lib/api/problem-details";

const verifyBodySchema = z.strictObject({
  dokumen: z.object({
    version: z.literal("veylora-sig-v1"),
    algorithm: z.literal("Ed25519"),
    keyId: z.string().min(1),
    fingerprintSha256: z.string().min(1),
    issuedAt: z.string().min(1),
    pemilikId: z.string().min(1),
    payload: z.record(z.string(), z.unknown()),
    signatureBase64: z.string().min(1),
  }),
  publicKeyPem: z.string().min(1).optional(),
});

/**
 * POST /api/v1/kripto/verifikasi
 * Memverifikasi integritas dan keaslian dokumen bertanda tangan Ed25519 secara fail-closed.
 * - Gagal verifikasi / kunci REVOKED / kunci salah -> 422 Unprocessable Content (Problem Details)
 * - Valid -> 200 OK
 */
export async function POST(request: Request) {
  const instance = "/api/v1/kripto/verifikasi";

  try {
    const parsedJson = await parseJsonBody(request, instance);
    if (!parsedJson.ok) {
      return parsedJson.response;
    }

    const parsedBody = verifyBodySchema.safeParse(parsedJson.data);
    if (!parsedBody.success) {
      return validationProblem(parsedBody.error, instance);
    }

    const hasil = verifikasiDokumen(
      parsedBody.data.dokumen as DokumenBertandaTangan,
      parsedBody.data.publicKeyPem
    );

    if (!hasil.valid) {
      return problemResponse({
        type: "https://veylora.local/problems/signature-verification-failed",
        title: "Signature Verification Failed",
        status: 422,
        detail: hasil.alasan,
        instance,
        errors: {
          verifikasi: [hasil.kode],
        },
      });
    }

    return NextResponse.json(
      { data: hasil },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(`POST ${instance} error:`, error);
    return internalServerProblem("Gagal memverifikasi dokumen.", instance);
  }
}
