import { NextResponse } from "next/server";
import { z } from "zod";

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Record<string, string[]>;
}

const PROBLEM_JSON_CONTENT_TYPE = "application/problem+json";

/**
 * Mengembalikan NextResponse berformat RFC 9457 Problem Details
 * dengan header Content-Type: application/problem+json.
 */
export function problemResponse(
  problem: ProblemDetails,
  headers?: HeadersInit
): NextResponse<ProblemDetails> {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", PROBLEM_JSON_CONTENT_TYPE);

  return NextResponse.json(problem, {
    status: problem.status,
    headers: responseHeaders,
  });
}

/**
 * Respons 400 Bad Request untuk payload JSON yang rusak atau tidak dapat di-parse.
 */
export function badRequestProblem(
  detail = "Body permintaan bukan JSON yang valid.",
  instance?: string
): NextResponse<ProblemDetails> {
  return problemResponse({
    type: "https://veylora.local/problems/bad-request",
    title: "Bad Request",
    status: 400,
    detail,
    ...(instance ? { instance } : {}),
  });
}

/**
 * Respons 422 Unprocessable Content untuk kegagalan validasi skema Zod.
 */
export function validationProblem(
  error: z.ZodError,
  instance?: string,
  detail = "Data permintaan tidak memenuhi aturan validasi."
): NextResponse<ProblemDetails> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    if (!fieldErrors[key]) {
      fieldErrors[key] = [];
    }
    fieldErrors[key].push(issue.message);
  }

  return problemResponse({
    type: "https://veylora.local/problems/validation-error",
    title: "Unprocessable Content",
    status: 422,
    detail,
    ...(instance ? { instance } : {}),
    errors: fieldErrors,
  });
}

/**
 * Respons 401 Unauthorized saat permintaan tidak memiliki sesi autentikasi valid.
 */
export function unauthorizedProblem(
  detail = "Autentikasi diperlukan untuk mengakses resource ini.",
  instance?: string
): NextResponse<ProblemDetails> {
  return problemResponse({
    type: "https://veylora.local/problems/unauthorized",
    title: "Unauthorized",
    status: 401,
    detail,
    ...(instance ? { instance } : {}),
  });
}

/**
 * Respons 403 Forbidden saat peran pengguna tidak memiliki izin akses.
 */
export function forbiddenProblem(
  detail = "Anda tidak memiliki izin untuk mengakses resource ini.",
  instance?: string
): NextResponse<ProblemDetails> {
  return problemResponse({
    type: "https://veylora.local/problems/forbidden",
    title: "Forbidden",
    status: 403,
    detail,
    ...(instance ? { instance } : {}),
  });
}

/**
 * Respons 404 Not Found saat resource tidak ditemukan.
 */
export function notFoundProblem(
  detail = "Resource yang diminta tidak ditemukan.",
  instance?: string
): NextResponse<ProblemDetails> {
  return problemResponse({
    type: "https://veylora.local/problems/not-found",
    title: "Not Found",
    status: 404,
    detail,
    ...(instance ? { instance } : {}),
  });
}

/**
 * Respons 409 Conflict untuk pelanggaran unik atau integritas relasi.
 */
export function conflictProblem(
  detail = "Permintaan bertentangan dengan kondisi resource saat ini.",
  instance?: string
): NextResponse<ProblemDetails> {
  return problemResponse({
    type: "https://veylora.local/problems/conflict",
    title: "Conflict",
    status: 409,
    detail,
    ...(instance ? { instance } : {}),
  });
}

/**
 * Respons 500 Internal Server Error untuk galat tak terduga.
 */
export function internalServerProblem(
  detail = "Terjadi kesalahan internal pada server.",
  instance?: string
): NextResponse<ProblemDetails> {
  return problemResponse({
    type: "https://veylora.local/problems/internal-server-error",
    title: "Internal Server Error",
    status: 500,
    detail,
    ...(instance ? { instance } : {}),
  });
}

/**
 * Membaca dan mem-parse JSON body secara aman; mengembalikan 400 Problem Details jika JSON rusak.
 */
export async function parseJsonBody(
  request: Request,
  instance?: string
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse<ProblemDetails> }
> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: badRequestProblem(
        "Format body bukan JSON yang valid.",
        instance
      ),
    };
  }
}

/**
 * Meng-await params Next.js 16 dan memvalidasi parameter `id` menggunakan skema Zod.
 */
export async function parseRouteId<T extends z.ZodTypeAny>(
  params: Promise<{ id: string }>,
  schema: T,
  instance?: string
): Promise<
  | { ok: true; id: z.infer<T> }
  | { ok: false; response: NextResponse<ProblemDetails> }
> {
  const resolved = await params;
  const parsed = schema.safeParse(resolved?.id);

  if (!parsed.success) {
    return {
      ok: false,
      response: validationProblem(
        parsed.error,
        instance,
        "Parameter ID tidak valid."
      ),
    };
  }

  return { ok: true, id: parsed.data };
}
