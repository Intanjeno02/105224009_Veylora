import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Pengalihan optimistik berbasis keberadaan cookie sesi Better Auth.
 * Bukan pengaman tunggal (lihat CVE-2025-29927); verifikasi sesi kriptografis
 * dan kepemilikan data tetap dijalankan di lib/dal.ts, Server Actions, dan Route Handlers.
 */
export function proxy(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);

  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/masuk", request.url));
  }

  return NextResponse.next();
}

export default proxy;

export const config = {
  matcher: ["/dasbor/:path*"],
};
