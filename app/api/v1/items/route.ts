import { NextResponse } from "next/server";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import { cariItemMilik } from "@/lib/layanan/item";
import {
  internalServerProblem,
  problemResponse,
  validationProblem,
} from "@/lib/api/problem-details";

const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(50, "Kata kunci pencarian maksimal 50 karakter.")
    .optional()
    .default(""),
});

/**
 * GET /api/v1/items?q=...
 * Pencarian aman item milik pengguna aktif menggunakan Prisma query builder (take: 50)
 * dan validasi panjang kata kunci dengan Zod (mitigasi OWASP A01 & A05).
 */
export async function GET(request: Request) {
  const instance = "/api/v1/items";

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return problemResponse({
        type: "https://veylora.local/problems/unauthorized",
        title: "Unauthorized",
        status: 401,
        detail: "Autentikasi diperlukan untuk membaca daftar item.",
        instance,
      });
    }

    const { searchParams } = new URL(request.url);
    const parsedQuery = searchQuerySchema.safeParse({
      q: searchParams.get("q") ?? "",
    });

    if (!parsedQuery.success) {
      return validationProblem(parsedQuery.error, instance);
    }

    const items = await cariItemMilik(pengguna, parsedQuery.data.q);
    return NextResponse.json({ data: items }, { status: 200 });
  } catch (error) {
    console.error(`GET ${instance} error:`, error);
    return internalServerProblem("Gagal mengambil daftar item.", instance);
  }
}
