import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { ambilSesi } from "@/lib/dal";
import { hapusItemMilik } from "@/lib/layanan/item";
import {
  internalServerProblem,
  notFoundProblem,
  parseRouteId,
  problemResponse,
} from "@/lib/api/problem-details";
import { userIdParamSchema } from "@/lib/schemas/v1-user-schema";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * DELETE /api/v1/items/[id]
 * Menghapus VaultItem berdasarkan kepemilikan sesi aktif:
 * - Tanpa sesi -> 401 Unauthorized (Problem Details)
 * - Bukan milik sendiri (IDOR) atau tidak ditemukan -> 404 Not Found (Problem Details)
 * - Pemilik sah -> 204 No Content
 */
export async function DELETE(_request: Request, context: RouteContext) {
  const resolvedParams = await context.params;
  const instance = `/api/v1/items/${resolvedParams?.id ?? ""}`;

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return problemResponse({
        type: "https://veylora.local/problems/unauthorized",
        title: "Unauthorized",
        status: 401,
        detail: "Autentikasi diperlukan untuk menghapus item.",
        instance,
      });
    }

    const parsedId = await parseRouteId(
      Promise.resolve(resolvedParams),
      userIdParamSchema,
      instance
    );
    if (!parsedId.ok) {
      return parsedId.response;
    }

    const terhapus = await hapusItemMilik(pengguna, parsedId.id);
    if (!terhapus) {
      return notFoundProblem("Item tidak ditemukan.", instance);
    }

    revalidateTag("items", "max");
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error(`DELETE ${instance} error:`, error);
    return internalServerProblem("Gagal menghapus item.", instance);
  }
}
