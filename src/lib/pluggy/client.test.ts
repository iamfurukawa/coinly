import { describe, expect, it, vi } from "vitest";
import { PluggyClient, PluggyError } from "./client";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Call = { url: string; init?: RequestInit };

function setup(handler: (url: URL, init?: RequestInit) => Response, now = () => 0) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), init });
    return handler(url, init);
  }) as unknown as typeof fetch;
  const client = new PluggyClient({
    clientId: "id",
    clientSecret: "secret",
    fetch: fetchMock,
    now,
  });
  return { client, calls };
}

const authCalls = (calls: Call[]) => calls.filter((c) => c.url.endsWith("/auth"));

describe("PluggyClient", () => {
  it("autentica uma vez e reaproveita a apiKey", async () => {
    const { client, calls } = setup((url, init) => {
      if (url.pathname === "/auth") {
        expect(JSON.parse(String(init?.body))).toEqual({ clientId: "id", clientSecret: "secret" });
        return json(200, { apiKey: "k1" });
      }
      expect((init?.headers as Record<string, string>)["X-API-KEY"]).toBe("k1");
      return json(200, { id: "item-1", status: "UPDATED" });
    });

    await client.getItem("item-1");
    await client.getItem("item-1");
    expect(authCalls(calls)).toHaveLength(1);
  });

  it("renova a apiKey quando expira", async () => {
    let t = 0;
    let n = 0;
    const { client, calls } = setup(
      (url) => (url.pathname === "/auth" ? json(200, { apiKey: `k${++n}` }) : json(200, {})),
      () => t,
    );
    await client.getItem("x");
    t += 2 * 60 * 60 * 1000; // +2h
    await client.getItem("x");
    expect(authCalls(calls)).toHaveLength(2);
  });

  it("reautentica e repete uma vez quando recebe 401", async () => {
    let n = 0;
    let itemCalls = 0;
    const { client, calls } = setup((url) => {
      if (url.pathname === "/auth") return json(200, { apiKey: `k${++n}` });
      itemCalls++;
      return itemCalls === 1 ? json(401, { message: "expired" }) : json(200, { id: "x" });
    });
    await expect(client.getItem("x")).resolves.toEqual({ id: "x" });
    expect(authCalls(calls)).toHaveLength(2);
  });

  it("não entra em loop se continuar 401", async () => {
    const { client } = setup((url) =>
      url.pathname === "/auth" ? json(200, { apiKey: "k" }) : json(401, {}),
    );
    await expect(client.getItem("x")).rejects.toBeInstanceOf(PluggyError);
  });

  it("lança PluggyError quando a autenticação falha", async () => {
    const { client } = setup(() => json(403, { message: "bad credentials" }));
    await expect(client.getItem("x")).rejects.toMatchObject({ name: "PluggyError", status: 403 });
  });

  it("autentica só uma vez com requisições simultâneas", async () => {
    const { client, calls } = setup((url) =>
      url.pathname === "/auth" ? json(200, { apiKey: "k" }) : json(200, {}),
    );
    await Promise.all([client.getItem("a"), client.getItem("b"), client.getItem("c")]);
    expect(authCalls(calls)).toHaveLength(1);
  });

  it("createConnectToken() faz POST e devolve o accessToken", async () => {
    const { client, calls } = setup((url) =>
      url.pathname === "/auth" ? json(200, { apiKey: "k" }) : json(200, { accessToken: "ct-1" }),
    );
    await expect(client.createConnectToken("item-9")).resolves.toBe("ct-1");
    const call = calls.find((c) => c.url.endsWith("/connect_token"))!;
    expect(call.init?.method).toBe("POST");
    expect(JSON.parse(String(call.init?.body))).toEqual({ itemId: "item-9" });
  });

  it("createConnectToken() lança PluggyError quando falha", async () => {
    const { client } = setup((url) =>
      url.pathname === "/auth" ? json(200, { apiKey: "k" }) : json(400, { message: "bad" }),
    );
    await expect(client.createConnectToken()).rejects.toMatchObject({ status: 400 });
  });

  it("raw() devolve status e corpo de erro sem lançar", async () => {
    let t = 1000;
    const { client } = setup(
      (url) => {
        if (url.pathname === "/auth") return json(200, { apiKey: "k" });
        t += 42;
        return json(404, { message: "Item not found" });
      },
      () => t,
    );
    const res = await client.raw("/items/nope", { a: "1", empty: "", undef: undefined });
    expect(res).toEqual({
      ok: false,
      status: 404,
      url: "/items/nope?a=1",
      durationMs: 42,
      body: { message: "Item not found" },
    });
  });

  it("percorre transações v2 seguindo o cursor, com os filtros", async () => {
    const { client, calls } = setup((url) => {
      if (url.pathname === "/auth") return json(200, { apiKey: "k" });
      expect(url.pathname).toBe("/v2/transactions");
      const after = url.searchParams.get("after");
      return after === null
        ? json(200, { results: [{ id: "t1" }, { id: "t2" }], next: "?accountId=acc-1&after=C2" })
        : json(200, { results: [{ id: "t3" }], next: null });
    });

    const ids: string[] = [];
    for await (const tx of client.transactions("acc-1", { dateFrom: "2026-01-01" })) {
      ids.push(tx.id);
    }

    expect(ids).toEqual(["t1", "t2", "t3"]);
    const txUrls = calls.filter((c) => c.url.includes("/transactions")).map((c) => new URL(c.url));
    expect(txUrls).toHaveLength(2);
    expect(txUrls[0].searchParams.get("accountId")).toBe("acc-1");
    expect(txUrls[0].searchParams.get("dateFrom")).toBe("2026-01-01");
    expect(txUrls[1].searchParams.get("after")).toBe("C2");
    expect(txUrls[1].searchParams.get("dateFrom")).toBe("2026-01-01");
  });

  it("paginação por cursor para se o cursor se repetir", async () => {
    let n = 0;
    const { client } = setup((url) =>
      url.pathname === "/auth"
        ? json(200, { apiKey: "k" })
        : json(200, { results: [{ id: `x${++n}` }], next: "?after=SAME" }),
    );
    const ids: string[] = [];
    for await (const inv of client.investments("item")) ids.push(inv.id);
    expect(ids).toEqual(["x1", "x2"]);
  });

  it("paginação por página (v1) percorre até totalPages", async () => {
    const { client } = setup((url) => {
      if (url.pathname === "/auth") return json(200, { apiKey: "k" });
      const page = Number(url.searchParams.get("page"));
      return json(200, { total: 3, totalPages: 2, page, results: [{ id: `p${page}` }] });
    });
    const ids: string[] = [];
    for await (const b of client.paginate<{ id: string }>("/bills", { accountId: "c" })) {
      ids.push(b.id);
    }
    expect(ids).toEqual(["p1", "p2"]);
  });
});
