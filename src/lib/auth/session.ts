import "server-only";
import { cookies } from "next/headers";
import { env } from "@/env";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "./token";

export async function createSession(): Promise<void> {
  const token = await signSessionToken(env("auth").SESSION_SECRET);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

/**
 * Verificação "de verdade" (Data Access Layer). O proxy faz só a checagem
 * otimista; toda leitura/escrita de dados deve chamar isto antes.
 */
export async function requireSession(): Promise<SessionPayload> {
  const cookieStore = await cookies();
  const session = await verifySessionToken(
    cookieStore.get(SESSION_COOKIE)?.value,
    env("auth").SESSION_SECRET,
  );
  if (!session) throw new Error("Não autenticado");
  return session;
}
