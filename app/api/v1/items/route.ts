import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import { buatItemMilik, cariItemMilik } from "@/lib/layanan/item";
import { skemaBuatItem } from "@/lib/skema-item";
import {
  internalServerProblem,
  parseJsonBody,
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

/**
 * POST /api/v1/items
 * Membuat VaultItem baru yang terikat pada pemilikId sesi aktif.
 */
export async function POST(request: Request) {
  const instance = "/api/v1/items";

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return problemResponse({
        type: "https://veylora.local/problems/unauthorized",
        title: "Unauthorized",
        status: 401,
        detail: "Autentikasi diperlukan untuk membuat item.",
        instance,
      });
    }

    const parsedJson = await parseJsonBody(request, instance);
    if (!parsedJson.ok) {
      return parsedJson.response;
    }

    const parsedBody = skemaBuatItem.safeParse(parsedJson.data);
    if (!parsedBody.success) {
      return validationProblem(parsedBody.error, instance);
    }

    const created = await buatItemMilik(pengguna, {
      name: parsedBody.data.name,
      username: parsedBody.data.username,
      email: parsedBody.data.email || null,
      url: parsedBody.data.url,
      category: parsedBody.data.category,
    });

    revalidateTag("items", "max");
    return NextResponse.json(
      { data: created },
      {
        status: 201,
        headers: {
          Location: `/api/v1/items/${created.id}`,
        },
      }
    );
  } catch (error) {
    console.error(`POST ${instance} error:`, error);
    return internalServerProblem("Gagal membuat item.", instance);
  }
}
