import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { problemResponse } from "@/lib/api/problem-details";

const CUACA_INSTANCE = "/api/v1/cuaca";

/**
 * GET /api/v1/cuaca
 * Mengambil data cuaca terkini tanpa cache (Cache-Control: no-store),
 * atau mengembalikan 503 Problem Details jika layanan eksternal gagal.
 */
export async function GET() {
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return problemResponse({
      type: "https://veylora.local/problems/service-unavailable",
      title: "Service Unavailable",
      status: 503,
      detail: "Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.",
      instance: CUACA_INSTANCE,
    });
  }

  return Response.json(cuaca, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
