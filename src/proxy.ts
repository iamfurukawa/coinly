import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/token";

/**
 * Checagem otimista de autenticação (só lê o cookie, sem banco).
 * - Páginas sem sessão → redirect para /login
 * - /api/* sem sessão → 401
 * - Rotas públicas: /login e webhooks (que têm autenticação própria)
 */

const PUBLIC_PREFIXES = ["/login", "/api/webhooks/"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic = PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));

  const secret = process.env.SESSION_SECRET;
  const session = secret
    ? await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, secret)
    : null;

  if (pathname === "/login" && session) {
    return NextResponse.redirect(new URL("/", req.nextUrl));
  }
  if (isPublic || session) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.nextUrl));
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
