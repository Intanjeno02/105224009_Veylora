import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  internalServerProblem,
  notFoundProblem,
  parseRouteId,
} from "@/lib/api/problem-details";
import { userIdParamSchema } from "@/lib/schemas/v1-user-schema";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * GET /api/v1/users/[id]/settings
 * Mengambil resource berelasi UserSettings milik pengguna berdasarkan ID pengguna.
 */
export async function GET(_request: Request, context: RouteContext) {
  const resolvedParams = await context.params;
  const instance = `/api/v1/users/${resolvedParams?.id ?? ""}/settings`;

  try {
    const parsedId = await parseRouteId(
      Promise.resolve(resolvedParams),
      userIdParamSchema,
      instance
    );
    if (!parsedId.ok) {
      return parsedId.response;
    }

    const user = await prisma.user.findUnique({
      where: { id: parsedId.id },
      select: {
        id: true,
        username: true,
        settings: {
          select: {
            id: true,
            displayName: true,
            notifications: true,
            userId: true,
          },
        },
      },
    });

    if (!user) {
      return notFoundProblem(
        `Pengguna dengan ID '${parsedId.id}' tidak ditemukan.`,
        instance
      );
    }

    if (!user.settings) {
      return notFoundProblem(
        `Pengaturan untuk pengguna dengan ID '${parsedId.id}' belum tersedia.`,
        instance
      );
    }

    return NextResponse.json(
      {
        data: user.settings,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(`GET ${instance} error:`, error);
    return internalServerProblem(
      "Gagal mengambil pengaturan pengguna.",
      instance
    );
  }
}
