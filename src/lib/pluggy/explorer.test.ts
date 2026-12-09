import { describe, expect, it } from "vitest";
import {
  buildRequest,
  CUSTOM_PRESET_ID,
  ExplorerInputError,
  inferShape,
  nextCursor,
  PRESETS,
} from "./explorer";

describe("buildRequest", () => {
  it("substitui parâmetros de path com encoding", () => {
    expect(buildRequest({ presetId: "account", values: { accountId: "a/b c" } })).toEqual({
      path: "/accounts/a%2Fb%20c",
      query: {},
    });
  });

  it("monta query só com valores preenchidos (trim)", () => {
    expect(
      buildRequest({
        presetId: "transactions",
        values: { accountId: " acc-1 ", dateFrom: "2026-01-01", dateTo: "", after: "CUR" },
      }),
    ).toEqual({
      path: "/v2/transactions",
      query: { accountId: "acc-1", dateFrom: "2026-01-01", after: "CUR" },
    });
  });

  it("ignora valores de parâmetros que o endpoint não tem", () => {
    // values é compartilhado entre endpoints no explorador
    expect(buildRequest({ presetId: "categories", values: { accountId: "x" } })).toEqual({
      path: "/categories",
      query: {},
    });
  });

  it("presets têm ids únicos e grupo", () => {
    const ids = PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PRESETS.every((p) => p.group)).toBe(true);
  });

  it("usa defaults (itemId do env) quando o campo está vazio", () => {
    expect(buildRequest({ presetId: "item", values: {} }, { itemId: "item-env" }).path).toBe(
      "/items/item-env",
    );
    expect(
      buildRequest({ presetId: "accounts", values: { itemId: "outro" } }, { itemId: "item-env" })
        .query,
    ).toEqual({ itemId: "outro" });
  });

  it("exige parâmetros obrigatórios", () => {
    expect(() => buildRequest({ presetId: "item", values: {} })).toThrow(ExplorerInputError);
    expect(() => buildRequest({ presetId: "transactions", values: {} })).toThrow(/accountId/);
  });

  it("rejeita preset desconhecido", () => {
    expect(() => buildRequest({ presetId: "nope", values: {} })).toThrow(ExplorerInputError);
  });

  it("todo placeholder de path tem um parâmetro correspondente", () => {
    for (const p of PRESETS) {
      for (const [, name] of p.path.matchAll(/\{(\w+)\}/g)) {
        expect(
          p.params.some((x) => x.name === name && x.in === "path"),
          `${p.id}.${name}`,
        ).toBe(true);
      }
    }
  });

  describe("caminho livre", () => {
    const custom = (customPath: string) =>
      buildRequest({ presetId: CUSTOM_PRESET_ID, values: {}, customPath });

    it("separa path e query", () => {
      expect(custom("/transactions?accountId=1&pageSize=5")).toEqual({
        path: "/transactions",
        query: { accountId: "1", pageSize: "5" },
      });
    });

    it.each([
      "items",
      "//evil.com/x",
      "https://evil.com/x",
      "/a b",
      "/a\\b",
      "/items/../auth",
      "/items/%2E%2E/auth",
      "/./auth",
      "",
    ])("rejeita %j", (p) => {
      expect(() => custom(p)).toThrow(ExplorerInputError);
    });
  });
});

describe("nextCursor", () => {
  it("extrai o after do next (com ou sem '?')", () => {
    expect(nextCursor({ next: "?accountId=a&after=CUR%3D1" })).toBe("CUR=1");
    expect(nextCursor({ next: "after=X" })).toBe("X");
  });

  it("devolve null na última página ou sem cursor", () => {
    expect(nextCursor({ next: null })).toBeNull();
    expect(nextCursor({ results: [] })).toBeNull();
    expect(nextCursor({ next: "?accountId=a" })).toBeNull();
    expect(nextCursor("x")).toBeNull();
  });
});

describe("inferShape", () => {
  it("analisa results de resposta paginada, com presença, nulls, tipos e exemplos", () => {
    const report = inferShape({
      total: 2,
      totalPages: 1,
      page: 1,
      results: [
        {
          id: "t1",
          amount: -10.5,
          date: "2026-11-30T03:00:00.000Z",
          merchant: { name: "ABC", cnpj: "123" },
          tags: ["a", "b"],
        },
        { id: "t2", amount: 20, date: "2026-12-01", merchant: null, extra: true },
      ],
    });

    expect(report.records).toBe(2);
    expect(report.source).toBe("results");
    const f = Object.fromEntries(report.fields.map((x) => [x.path, x]));

    expect(f.id).toMatchObject({ types: ["string"], present: 2, nulls: 0, example: "t1" });
    expect(f.amount.types).toEqual(["number"]);
    expect(f.date.types).toEqual(["date"]);
    expect(f.merchant).toMatchObject({ types: ["null", "object"], present: 2, nulls: 1 });
    expect(f["merchant.cnpj"]).toMatchObject({ present: 1, example: "123" });
    expect(f["tags[]"]).toMatchObject({ types: ["string"], present: 1 });
    expect(f.extra).toMatchObject({ types: ["boolean"], present: 1 });
    expect(report.fields.map((x) => x.path)).toEqual([...report.fields.map((x) => x.path)].sort());
  });

  it("analisa objeto único e array na raiz", () => {
    expect(inferShape({ id: "x" })).toMatchObject({ records: 1, source: "object" });
    expect(inferShape([{ id: 1 }, { id: 2 }])).toMatchObject({ records: 2, source: "array" });
  });

  it("trunca exemplos longos", () => {
    const { fields } = inferShape({ d: "x".repeat(200) });
    expect(fields[0].example?.length).toBeLessThanOrEqual(81);
  });
});
