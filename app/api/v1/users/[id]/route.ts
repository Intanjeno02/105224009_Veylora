import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { Prisma } from "@/lib/generated/prisma/client";
import prisma from "@/lib/prisma";
import {
  conflictProblem,
  internalServerProblem,
  notFoundProblem,
  parseJsonBody,
  parseRouteId,
  validationProblem,
} from "@/lib/api/problem-details";
import {
  updateUserSchema,
  userIdParamSchema,
} from "@/lib/schemas/v1-user-schema";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const userSafeSelect = {
  id: true,
  username: true,
  createdAt: true,
  updatedAt: true,
  settings: {
    select: {
      id: true,
      displayName: true,
      notifications: true,
    },
  },
} satisfies Prisma.UserSelect;

/**
 * GET /api/v1/users/[id]
 * Mengambil detail satu pengguna berdasarkan ID.
 */
export async function GET(_request: Request, context: RouteContext) {
  const resolvedParams = await context.params;
  const instance = `/api/v1/users/${resolvedParams?.id ?? ""}`;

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
      select: userSafeSelect,
    });

    if (!user) {
      return notFoundProblem(
        `Pengguna dengan ID '${parsedId.id}' tidak ditemukan.`,
        instance
      );
    }

    return NextResponse.json({ data: user }, { status: 200 });
  } catch (error) {
    console.error(`GET ${instance} error:`, error);
    return internalServerProblem("Gagal mengambil detail pengguna.", instance);
  }
}

/**
 * PATCH /api/v1/users/[id]
 * Memperbarui sebagian data pengguna dan/atau relasi UserSettings (minimal satu field).
 */
export async function PATCH(request: Request, context: RouteContext) {
  const resolvedParams = await context.params;
  const instance = `/api/v1/users/${resolvedParams?.id ?? ""}`;

  try {
    const parsedId = await parseRouteId(
      Promise.resolve(resolvedParams),
      userIdParamSchema,
      instance
    );
    if (!parsedId.ok) {
      return parsedId.response;
    }

    const parsedBody = await parseJsonBody(request, instance);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const validation = updateUserSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return validationProblem(
        validation.error,
        instance,
        "Data pembaruan pengguna tidak valid."
      );
    }

    const { username, displayName, notifications } = validation.data;
    const hasSettingsUpdate =
      displayName !== undefined || notifications !== undefined;

    const updatedUser = await prisma.user.update({
      where: { id: parsedId.id },
      data: {
        ...(username !== undefined ? { username: username.toLowerCase() } : {}),
        ...(hasSettingsUpdate
          ? {
              settings: {
                upsert: {
                  create: {
                    displayName: displayName ?? null,
                    notifications: notifications ?? false,
                  },
                  update: {
                    ...(displayName !== undefined ? { displayName } : {}),
                    ...(notifications !== undefined ? { notifications } : {}),
                  },
                },
              },
            }
          : {}),
      },
      select: userSafeSelect,
    });

    revalidateTag("users", "max");

    return NextResponse.json({ data: updatedUser }, { status: 200 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return notFoundProblem(
          `Pengguna dengan ID '${resolvedParams?.id ?? ""}' tidak ditemukan.`,
          instance
        );
      }
      if (error.code === "P2002") {
        return conflictProblem("Username sudah digunakan.", instance);
      }
    }

    console.error(`PATCH ${instance} error:`, error);
    return internalServerProblem("Gagal memperbarui data pengguna.", instance);
  }
}

/**
 * DELETE /api/v1/users/[id]
 * Menghapus pengguna berdasarkan ID; mengembalikan 204 tanpa body jika berhasil,
 * 404 jika tidak ditemukan, dan 409 jika terjadi konflik integritas relasi (FK).
 */
export async function DELETE(_request: Request, context: RouteContext) {
  const resolvedParams = await context.params;
  const instance = `/api/v1/users/${resolvedParams?.id ?? ""}`;

  try {
    const parsedId = await parseRouteId(
      Promise.resolve(resolvedParams),
      userIdParamSchema,
      instance
    );
    if (!parsedId.ok) {
      return parsedId.response;
    }

    await prisma.user.delete({
      where: { id: parsedId.id },
    });

    revalidateTag("users", "max");

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return notFoundProblem(
          `Pengguna dengan ID '${resolvedParams?.id ?? ""}' tidak ditemukan.`,
          instance
        );
      }
      if (error.code === "P2003") {
        return conflictProblem(
          "Pengguna tidak dapat dihapus karena masih memiliki data relasi yang terikat.",
          instance
        );
      }
    }

    console.error(`DELETE ${instance} error:`, error);
    return internalServerProblem("Gagal menghapus pengguna.", instance);
  }
}
