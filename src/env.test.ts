import { afterEach, describe, expect, it, vi } from "vitest";

// env() guarda cache por grupo; reimporta o módulo a cada teste.
const load = async () => (await import("./env")).env;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("env", () => {
  it("trata variável opcional vazia como ausente", async () => {
    vi.stubEnv("PLUGGY_CLIENT_ID", "id");
    vi.stubEnv("PLUGGY_CLIENT_SECRET", "secret");
    vi.stubEnv("PLUGGY_ITEM_ID", "");
    expect((await load())("pluggy").PLUGGY_ITEM_ID).toBeUndefined();
  });

  it("acusa obrigatória vazia com o nome da variável", async () => {
    vi.stubEnv("PLUGGY_CLIENT_ID", "");
    vi.stubEnv("PLUGGY_CLIENT_SECRET", "secret");
    const env = await load();
    expect(() => env("pluggy")).toThrow(/PLUGGY_CLIENT_ID: não preenchida/);
  });
});
