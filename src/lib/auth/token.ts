import { SignJWT, jwtVerify } from "jose";

/**
 * Token de sessão (JWT HS256). Módulo puro — sem APIs do Next — para poder
 * ser usado no proxy, em Server Actions e nos testes.
 */

export const SESSION_COOKIE = "coinly_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 dias

/** App de um usuário só: o "subject" é fixo. */
export const OWNER_SUBJECT = "owner";

export type SessionPayload = { sub: string };

const key = (secret: string) => new TextEncoder().encode(secret);

export async function signSessionToken(
  secret: string,
  ttlSeconds: number = SESSION_TTL_SECONDS,
): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(OWNER_SUBJECT)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key(secret));
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
    return payload.sub === OWNER_SUBJECT ? { sub: payload.sub } : null;
  } catch {
    return null;
  }
}
