import type {
  PageResponse,
  PluggyAccount,
  PluggyCategory,
  PluggyInvestment,
  PluggyItem,
  PluggyTransaction,
} from "./types";

export const PLUGGY_BASE_URL = "https://api.pluggy.ai";

/** A apiKey da Pluggy vale 2h; renovamos com folga. */
const API_KEY_TTL_MS = 100 * 60 * 1000; // 1h40

export class PluggyError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = "PluggyError";
  }
}

export type PluggyClientOptions = {
  clientId: string;
  clientSecret: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
};

export type Query = Record<string, string | number | undefined>;

export type RawResponse = {
  ok: boolean;
  status: number;
  /** path + query string (sem host) */
  url: string;
  durationMs: number;
  body: unknown;
};

export class PluggyClient {
  private apiKey: string | null = null;
  private apiKeyExpiresAt = 0;
  private pendingAuth: Promise<string> | null = null;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;

  constructor(private readonly opts: PluggyClientOptions) {
    this.baseUrl = opts.baseUrl ?? PLUGGY_BASE_URL;
    this.fetchImpl = opts.fetch ?? fetch;
    this.now = opts.now ?? Date.now;
  }

  // ---------- auth ----------

  private async getApiKey(): Promise<string> {
    if (this.apiKey && this.now() < this.apiKeyExpiresAt) return this.apiKey;
    // Evita várias autenticações simultâneas.
    this.pendingAuth ??= this.authenticate().finally(() => {
      this.pendingAuth = null;
    });
    return this.pendingAuth;
  }

  private async authenticate(): Promise<string> {
    const res = await this.fetchImpl(`${this.baseUrl}/auth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId: this.opts.clientId, clientSecret: this.opts.clientSecret }),
    });
    const body = await parseBody(res);
    if (!res.ok || !isObject(body) || typeof body.apiKey !== "string") {
      throw new PluggyError(`Falha ao autenticar na Pluggy (${res.status})`, res.status, body);
    }
    this.apiKey = body.apiKey;
    this.apiKeyExpiresAt = this.now() + API_KEY_TTL_MS;
    return body.apiKey;
  }

  private invalidateApiKey() {
    this.apiKey = null;
    this.apiKeyExpiresAt = 0;
  }

  // ---------- http ----------

  /**
   * GET cru: devolve status, corpo e duração sem lançar erro em 4xx/5xx
   * (usado pelo explorador /admin/pluggy). Reautentica uma vez em 401.
   */
  async raw(path: string, query: Query = {}): Promise<RawResponse> {
    const url = new URL(path, this.baseUrl);
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
    const started = this.now();
    let res = await this.get(url);
    if (res.status === 401) {
      this.invalidateApiKey();
      res = await this.get(url);
    }
    const body = await parseBody(res);
    return {
      ok: res.ok,
      status: res.status,
      url: url.pathname + url.search,
      durationMs: this.now() - started,
      body,
    };
  }

  private async get(url: URL) {
    return this.fetchImpl(url, {
      headers: { "X-API-KEY": await this.getApiKey(), accept: "application/json" },
    });
  }

  async request<T>(path: string, query: Query = {}): Promise<T> {
    const res = await this.raw(path, query);
    if (!res.ok) {
      throw new PluggyError(
        `Pluggy ${res.url.split("?")[0]} respondeu ${res.status}`,
        res.status,
        res.body,
      );
    }
    return res.body as T;
  }

  /** Percorre todas as páginas de um endpoint paginado. */
  async *paginate<T>(path: string, query: Query = {}, pageSize = 500): AsyncGenerator<T> {
    let page = 1;
    while (true) {
      const res = await this.request<PageResponse<T>>(path, { ...query, page, pageSize });
      yield* res.results;
      if (page >= res.totalPages || res.results.length === 0) return;
      page++;
    }
  }

  /**
   * Token de curta duração para o widget Pluggy Connect (frontend).
   * Com `itemId`, o widget abre no modo de atualização/reconexão desse item.
   */
  async createConnectToken(itemId?: string): Promise<string> {
    const send = async () =>
      this.fetchImpl(`${this.baseUrl}/connect_token`, {
        method: "POST",
        headers: { "X-API-KEY": await this.getApiKey(), "content-type": "application/json" },
        body: JSON.stringify(itemId ? { itemId } : {}),
      });
    let res = await send();
    if (res.status === 401) {
      this.invalidateApiKey();
      res = await send();
    }
    const body = await parseBody(res);
    if (!res.ok || !isObject(body) || typeof body.accessToken !== "string") {
      throw new PluggyError(`Falha ao criar connect token (${res.status})`, res.status, body);
    }
    return body.accessToken;
  }

  // ---------- endpoints ----------

  getItem(itemId: string) {
    return this.request<PluggyItem>(`/items/${encodeURIComponent(itemId)}`);
  }

  async listAccounts(itemId: string) {
    return (await this.request<PageResponse<PluggyAccount>>("/accounts", { itemId })).results;
  }

  /** `from`/`to` no formato YYYY-MM-DD. */
  transactions(accountId: string, range: { from?: string; to?: string } = {}) {
    return this.paginate<PluggyTransaction>("/transactions", { accountId, ...range });
  }

  investments(itemId: string) {
    return this.paginate<PluggyInvestment>("/investments", { itemId });
  }

  async listCategories() {
    return (await this.request<PageResponse<PluggyCategory>>("/categories")).results;
  }
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}
