import { NextResponse } from "next/server";
import { ambilSesi, memilikiPeran } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import prisma from "@/lib/prisma";
import {
  forbiddenProblem,
  internalServerProblem,
  unauthorizedProblem,
} from "@/lib/api/problem-details";

/**
 * GET /api/v1/audit/ringkasan
 * Endpoint khusus peran AUDITOR untuk memantau statistik agregat sistem
 * tanpa pernah membuka passwordHash, encryptedPassword, atau isi brankas pengguna lain.
 * - Tamu (tanpa sesi) -> 401 Unauthorized (RFC 9457)
 * - Peran USER -> 403 Forbidden (RFC 9457) + catatKejadian("akses_ditolak")
 * - Peran AUDITOR -> 200 OK
 */
export async function GET() {
  const instance = "/api/v1/audit/ringkasan";

  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      catatKejadian("autentikasi_gagal", {
        userId: null,
        rute: `GET ${instance}`,
        alasan: "Permintaan tanpa sesi valid",
      });
      return unauthorizedProblem(
        "Autentikasi diperlukan untuk melihat ringkasan audit.",
        instance
      );
    }

    if (!memilikiPeran(pengguna, ["AUDITOR"])) {
      catatKejadian("akses_ditolak", {
        userId: pengguna.id,
        rute: `GET ${instance}`,
        alasan: `Peran ${pengguna.role ?? "USER"} tidak memiliki izin AUDITOR`,
      });
      return forbiddenProblem(
        "Akses ditolak. Endpoint ini hanya tersedia untuk peran AUDITOR.",
        instance
      );
    }

    const [totalPengguna, totalVaultItem, penggunaNotifikasiAktif] =
      await Promise.all([
        prisma.user.count(),
        prisma.vaultItem.count(),
        prisma.userSettings.count({ where: { notifications: true } }),
      ]);

    return NextResponse.json(
      {
        data: {
          totalPengguna,
          totalVaultItem,
          penggunaNotifikasiAktif,
          diambilPada: new Date().toISOString(),
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(`GET ${instance} error:`, error);
    return internalServerProblem(
      "Gagal memuat ringkasan audit keamanan.",
      instance
    );
  }
}
