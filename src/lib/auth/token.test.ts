import { describe, expect, it } from "vitest";
import { OWNER_SUBJECT, signSessionToken, verifySessionToken } from "./token";

const SECRET = "a".repeat(32);

describe("session token", () => {
  it("valida um token assinado com o mesmo segredo", async () => {
    const token = await signSessionToken(SECRET);
    expect(await verifySessionToken(token, SECRET)).toEqual({ sub: OWNER_SUBJECT });
  });

  it("rejeita token com segredo diferente", async () => {
    const token = await signSessionToken(SECRET);
    expect(await verifySessionToken(token, "b".repeat(32))).toBeNull();
  });

  it("rejeita token expirado", async () => {
    const token = await signSessionToken(SECRET, -10);
    expect(await verifySessionToken(token, SECRET)).toBeNull();
  });

  it("rejeita token ausente ou lixo", async () => {
    expect(await verifySessionToken(undefined, SECRET)).toBeNull();
    expect(await verifySessionToken("nao-e-jwt", SECRET)).toBeNull();
  });
});
