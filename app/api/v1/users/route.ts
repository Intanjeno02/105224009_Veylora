import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { hash } from "bcryptjs";
import { Prisma } from "@/lib/generated/prisma/client";
import prisma from "@/lib/prisma";
import {
  conflictProblem,
  internalServerProblem,
  parseJsonBody,
  validationProblem,
} from "@/lib/api/problem-details";
import {
  createUserSchema,
  listUsersQuerySchema,
} from "@/lib/schemas/v1-user-schema";

const COLLECTION_INSTANCE = "/api/v1/users";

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
 * GET /api/v1/users
 * Mengambil daftar pengguna dengan validasi query, filter, paginasi, dan meta total melalui transaksi.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawQuery: Record<string, string> = {};

    for (const key of ["page", "limit", "search", "notifications"]) {
      const value = searchParams.get(key);
      if (value !== null) {
        rawQuery[key] = value;
      }
    }

    const parsedQuery = listUsersQuerySchema.safeParse(rawQuery);
    if (!parsedQuery.success) {
      return validationProblem(
        parsedQuery.error,
        COLLECTION_INSTANCE,
        "Parameter query tidak valid."
      );
    }

    const { page, limit, search, notifications } = parsedQuery.data;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: "insensitive" } },
              {
                settings: {
                  is: {
                    displayName: { contains: search, mode: "insensitive" },
                  },
                },
              },
            ],
          }
        : {}),
      ...(notifications !== undefined
        ? {
            settings: {
              is: {
                notifications,
              },
            },
          }
        : {}),
    };

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: userSafeSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json(
      {
        data: users,
        meta: {
          page,
          limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / limit),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/v1/users error:", error);
    return internalServerProblem(
      "Gagal mengambil daftar pengguna.",
      COLLECTION_INSTANCE
    );
  }
}

/**
 * POST /api/v1/users
 * Membuat pengguna baru beserta relasi UserSettings dan mengembalikan 201 + header Location.
 */
export async function POST(request: Request) {
  try {
    const parsedBody = await parseJsonBody(request, COLLECTION_INSTANCE);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const validation = createUserSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return validationProblem(
        validation.error,
        COLLECTION_INSTANCE,
        "Data pengguna tidak valid."
      );
    }

    const username = validation.data.username.toLowerCase();
    const { password, displayName, notifications } = validation.data;

    if (Buffer.byteLength(password, "utf8") > 72) {
      return validationProblem(
        createUserSchema.safeParse({
          ...validation.data,
          password: "a".repeat(73),
        }).error!,
        COLLECTION_INSTANCE,
        "Ukuran password maksimal 72 byte."
      );
    }

    const passwordHash = await hash(password, 12);

    const createdUser = await prisma.user.create({
      data: {
        username,
        passwordHash,
        settings: {
          create: {
            displayName: displayName ?? username,
            notifications,
          },
        },
      },
      select: userSafeSelect,
    });

    revalidateTag("users", "max");

    return NextResponse.json(
      { data: createdUser },
      {
        status: 201,
        headers: {
          Location: `${COLLECTION_INSTANCE}/${createdUser.id}`,
        },
      }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return conflictProblem(
        "Username sudah digunakan.",
        COLLECTION_INSTANCE
      );
    }

    console.error("POST /api/v1/users error:", error);
    return internalServerProblem(
      "Gagal membuat pengguna baru.",
      COLLECTION_INSTANCE
    );
  }
}
