import { NextResponse } from "next/server";
import { daftarKunciPublik } from "@/lib/kripto/manajemen-kunci";
import { internalServerProblem } from "@/lib/api/problem-details";

/**
 * GET /api/v1/kripto/kunci-publik
 * Mengembalikan registri kunci publik Ed25519 beserta sidik jari SHA-256
 * untuk memverifikasi keaslian kunci publik (tanpa pernah membocorkan kunci privat).
 */
export async function GET() {
  const instance = "/api/v1/kripto/kunci-publik";

  try {
    const kunci = daftarKunciPublik();
    return NextResponse.json(
      { data: kunci },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(`GET ${instance} error:`, error);
    return internalServerProblem("Gagal mengambil registri kunci publik.", instance);
  }
}
