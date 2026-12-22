import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import { ambilItemMilik, hapusItemMilik } from "@/lib/layanan/item";
import { catatKejadian } from "@/lib/log-keamanan";
import prisma from "@/lib/prisma";
import {
  badRequestProblem,
  internalServerProblem,
  notFoundProblem,
  parseRouteId,
  problemResponse,
  validationProblem,
} from "@/lib/api/problem-details";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const itemIdParamSchema = z
  .string()
  .trim()
  .min(1, "ID item wajib diisi.")
  .max(64, "ID item terlalu panjang.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Format ID item tidak valid.");

const patchItemBodySchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, "Nama layanan tidak boleh kosong.")
      .max(100, "Nama layanan maksimal 100 karakter.")
      .optional(),
    username: z
      .string()
      .trim()
      .min(1, "Username tidak boleh kosong.")
      .max(100, "Username maksimal 100 karakter.")
      .optional(),
    email: z
      .string()
      .trim()
      .email("Format email tidak valid.")
      .nullable()
      .optional(),
    url: z
      .string()
      .trim()
      .url("Format URL tidak valid.")
      .max(2048, "URL maksimal 2048 karakter.")
      .optional(),
    category: z
      .string()
      .trim()
      .min(1, "Kategori tidak boleh kosong.")
      .max(50, "Kategori maksimal 50 karakter.")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field harus diisi untuk pembaruan.",
  });

/**
 * GET /api/v1/items/[id]
 * Mengambil detail satu VaultItem milik pengguna aktif (IDOR prevention -> 404).
 */
export async function GET(_request: Request, context: RouteContext) {
  const resolvedParams = await context.params;
  const instance = `/api/v1/items/${resolvedParams?.id ?? ""}`;

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return problemResponse({
        type: "https://veylora.local/problems/unauthorized",
        title: "Unauthorized",
        status: 401,
        detail: "Autentikasi diperlukan untuk membaca detail item.",
        instance,
      });
    }

    const parsedId = await parseRouteId(
      Promise.resolve(resolvedParams),
      itemIdParamSchema,
      instance
    );
    if (!parsedId.ok) {
      return parsedId.response;
    }

    const item = await ambilItemMilik(pengguna, parsedId.id);
    if (!item) {
      catatKejadian("akses_ditolak", {
        userId: pengguna.id,
        itemId: parsedId.id,
        rute: "GET /api/v1/items/[id]",
      });
      return notFoundProblem("Item tidak ditemukan.", instance);
    }

    return NextResponse.json({ data: item }, { status: 200 });
  } catch (error) {
    console.error(`GET ${instance} error:`, error);
    return internalServerProblem("Gagal mengambil detail item.", instance);
  }
}

/**
 * PATCH /api/v1/items/[id]
 * Memperbarui VaultItem dengan aturan kepemilikan ketat (strict ownership, tanpa bypass admin):
 * - Tanpa sesi -> 401 Unauthorized (Problem Details)
 * - Body bukan JSON -> 400 Bad Request
 * - ID/body tidak valid atau mengandung field terlarang (strictObject) -> 422 Unprocessable Content
 * - Bukan milik sendiri (IDOR) atau tidak ditemukan -> catatKejadian("akses_ditolak") + 404 Not Found
 * - Pemilik sah -> 200 OK
 */
export async function PATCH(request: Request, context: RouteContext) {
  const resolvedParams = await context.params;
  const instance = `/api/v1/items/${resolvedParams?.id ?? ""}`;

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return problemResponse({
        type: "https://veylora.local/problems/unauthorized",
        title: "Unauthorized",
        status: 401,
        detail: "Autentikasi diperlukan untuk mengubah item.",
        instance,
      });
    }

    const parsedId = await parseRouteId(
      Promise.resolve(resolvedParams),
      itemIdParamSchema,
      instance
    );
    if (!parsedId.ok) {
      return parsedId.response;
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return badRequestProblem("Body permintaan bukan JSON yang valid.", instance);
    }

    const parsedBody = patchItemBodySchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return validationProblem(parsedBody.error, instance);
    }

    const hasil = await prisma.vaultItem.updateMany({
      where: {
        id: parsedId.id,
        pemilikId: pengguna.id,
      },
      data: parsedBody.data,
    });

    if (hasil.count === 0) {
      catatKejadian("akses_ditolak", {
        userId: pengguna.id,
        itemId: parsedId.id,
        rute: "PATCH /api/v1/items/[id]",
      });
      return notFoundProblem("Item tidak ditemukan.", instance);
    }

    const updated = await prisma.vaultItem.findFirst({
      where: {
        id: parsedId.id,
        pemilikId: pengguna.id,
      },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        url: true,
        category: true,
        pemilikId: true,
        updatedAt: true,
      },
    });

    revalidateTag("items", "max");
    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (error) {
    console.error(`PATCH ${instance} error:`, error);
    return internalServerProblem("Gagal memperbarui item.", instance);
  }
}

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
      itemIdParamSchema,
      instance
    );
    if (!parsedId.ok) {
      return parsedId.response;
    }

    const terhapus = await hapusItemMilik(pengguna, parsedId.id);
    if (!terhapus) {
      catatKejadian("akses_ditolak", {
        userId: pengguna.id,
        itemId: parsedId.id,
        rute: "DELETE /api/v1/items/[id]",
      });
      return notFoundProblem("Item tidak ditemukan.", instance);
    }

    revalidateTag("items", "max");
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error(`DELETE ${instance} error:`, error);
    return internalServerProblem("Gagal menghapus item.", instance);
  }
}
