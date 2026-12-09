import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("password", () => {
  it("aceita a senha correta e rejeita a errada", async () => {
    const hash = await hashPassword("s3nha-forte");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(await verifyPassword("s3nha-forte", hash)).toBe(true);
    expect(await verifyPassword("outra", hash)).toBe(false);
  });

  it("não usa '$' (o loader de .env do Next expandiria como variável)", async () => {
    expect(await hashPassword("s3nha-forte")).not.toContain("$");
  });

  it("gera salts diferentes para a mesma senha", async () => {
    expect(await hashPassword("x")).not.toBe(await hashPassword("x"));
  });

  it("rejeita hash malformado sem lançar erro", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "bcrypt:abc")).toBe(false);
    expect(await verifyPassword("x", "scrypt:16384:8:1::")).toBe(false);
  });

  it("não aceita senha vazia ao gerar hash", async () => {
    await expect(hashPassword("")).rejects.toThrow();
  });
});
