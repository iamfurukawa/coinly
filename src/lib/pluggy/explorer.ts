/**
 * Explorador da API Pluggy (/admin/pluggy) — lógica pura, sem I/O.
 * Só GET: o explorador nunca altera nada na Pluggy.
 */

export type ParamDef = {
  name: string;
  in: "path" | "query";
  required?: boolean;
  placeholder?: string;
  hint?: string;
};

export type Preset = {
  id: string;
  /** Agrupamento no seletor (por recurso da API). */
  group: string;
  label: string;
  /** Caminho com placeholders `{param}` para parâmetros de path. */
  path: string;
  params: ParamDef[];
  description?: string;
};

const page: ParamDef[] = [
  { name: "page", in: "query", placeholder: "1" },
  { name: "pageSize", in: "query", placeholder: "20 (máx. 500)" },
];

/** Paginação por cursor (endpoints /v2): preenchido pelo botão "Próxima página". */
const cursor: ParamDef = {
  name: "after",
  in: "query",
  hint: "cursor; use o botão “Próxima página”",
};

/** Usado quando o campo itemId fica vazio. */
export const ITEM_ID_FROM_ENV_HINT = "vazio = PLUGGY_ITEM_ID do .env";

const itemIdQuery: ParamDef = { name: "itemId", in: "query", hint: ITEM_ID_FROM_ENV_HINT };
const itemIdPath: ParamDef = { name: "itemId", in: "path", hint: ITEM_ID_FROM_ENV_HINT };

/**
 * Endpoints GET de leitura relevantes para o Coinly, conforme a referência da Pluggy
 * (https://docs.pluggy.ai/en/reference). Produtos de pagamento (Payments, Smart Transfers,
 * Boleto) ficam de fora — use o caminho livre se precisar.
 */
export const PRESETS: Preset[] = [
  // ---- Items ----
  {
    id: "item",
    group: "Items",
    label: "Item",
    path: "/items/{itemId}",
    params: [itemIdPath],
    description: "Status da conexão, conector, última atualização.",
  },
  {
    id: "items-list",
    group: "Items",
    label: "Listar items (v2)",
    path: "/v2/items",
    params: [
      { name: "connectorId", in: "query", placeholder: "200 = MeuPluggy" },
      { name: "clientUserId", in: "query" },
      cursor,
    ],
    description: "Todos os items do seu clientId (mais recentes primeiro).",
  },
  {
    id: "item-resources",
    group: "Items",
    label: "Recursos do item",
    path: "/items/{itemId}/resources",
    params: [itemIdPath],
    description: "Quais produtos (contas, transações, investimentos…) o item disponibiliza.",
  },
  {
    id: "consents",
    group: "Items",
    label: "Consentimentos",
    path: "/consents",
    params: [itemIdQuery],
    description: "Consentimentos Open Finance do item.",
  },
  {
    id: "consent",
    group: "Items",
    label: "Consentimento",
    path: "/consents/{consentId}",
    params: [{ name: "consentId", in: "path", required: true }],
  },
  // ---- Conectores ----
  {
    id: "connectors",
    group: "Conectores",
    label: "Listar conectores",
    path: "/connectors",
    params: [
      { name: "name", in: "query", placeholder: "MeuPluggy" },
      { name: "countries", in: "query", placeholder: "BR" },
    ],
  },
  {
    id: "connector",
    group: "Conectores",
    label: "Conector",
    path: "/connectors/{connectorId}",
    params: [{ name: "connectorId", in: "path", required: true, placeholder: "200" }],
  },
  // ---- Contas ----
  {
    id: "accounts",
    group: "Contas",
    label: "Contas do item",
    path: "/accounts",
    params: [itemIdQuery, { name: "type", in: "query", placeholder: "BANK | CREDIT" }],
    description: "Conta corrente, cartão de crédito etc. Pegue os accountId daqui.",
  },
  {
    id: "account",
    group: "Contas",
    label: "Conta",
    path: "/accounts/{accountId}",
    params: [{ name: "accountId", in: "path", required: true }],
  },
  {
    id: "account-balance",
    group: "Contas",
    label: "Saldo em tempo real",
    path: "/accounts/{accountId}/balance",
    params: [{ name: "accountId", in: "path", required: true }],
    description:
      "Só para conectores Open Finance (no MeuPluggy responde 400 “connector is not open finance”).",
  },
  // ---- Transações ----
  {
    id: "transactions",
    group: "Transações",
    label: "Transações da conta (v2)",
    path: "/v2/transactions",
    params: [
      { name: "accountId", in: "query", required: true },
      { name: "dateFrom", in: "query", placeholder: "AAAA-MM-DD" },
      { name: "dateTo", in: "query", placeholder: "AAAA-MM-DD" },
      { name: "createdAtFrom", in: "query", placeholder: "AAAA-MM-DDThh:mm:ss.000Z" },
      { name: "ids", in: "query", placeholder: "id1,id2" },
      cursor,
    ],
    description:
      "Paginado por cursor (até 500 por página). dateFrom não combina com createdAtFrom. O /transactions v1 foi descontinuado (410).",
  },
  {
    id: "transaction",
    group: "Transações",
    label: "Transação",
    path: "/transactions/{transactionId}",
    params: [{ name: "transactionId", in: "path", required: true }],
  },
  // ---- Cartão ----
  {
    id: "bills",
    group: "Cartão de crédito",
    label: "Faturas do cartão",
    path: "/bills",
    params: [
      { name: "accountId", in: "query", required: true, hint: "conta do tipo CREDIT" },
      ...page,
    ],
  },
  {
    id: "bill",
    group: "Cartão de crédito",
    label: "Fatura",
    path: "/bills/{billId}",
    params: [{ name: "billId", in: "path", required: true }],
  },
  // ---- Investimentos ----
  {
    id: "investments",
    group: "Investimentos",
    label: "Investimentos do item (v2)",
    path: "/v2/investments",
    params: [itemIdQuery, { name: "type", in: "query" }, cursor],
  },
  {
    id: "investment",
    group: "Investimentos",
    label: "Investimento",
    path: "/investments/{investmentId}",
    params: [{ name: "investmentId", in: "path", required: true }],
  },
  {
    id: "investment-transactions",
    group: "Investimentos",
    label: "Movimentações do investimento (v2)",
    path: "/v2/investments/{investmentId}/transactions",
    params: [
      { name: "investmentId", in: "path", required: true },
      { name: "dateFrom", in: "query", placeholder: "AAAA-MM-DD" },
      { name: "dateTo", in: "query", placeholder: "AAAA-MM-DD" },
      cursor,
    ],
  },
  {
    id: "investments-v1",
    group: "Investimentos",
    label: "Investimentos do item (v1)",
    path: "/investments",
    params: [itemIdQuery, { name: "type", in: "query" }, ...page],
    description: "Versão paginada por página; a Pluggy recomenda a v2.",
  },
  // ---- Titular / crédito ----
  {
    id: "identity",
    group: "Titular e crédito",
    label: "Identidade do titular",
    path: "/identity",
    params: [itemIdQuery],
  },
  {
    id: "loans",
    group: "Titular e crédito",
    label: "Empréstimos",
    path: "/loans",
    params: [itemIdQuery],
  },
  {
    id: "loan",
    group: "Titular e crédito",
    label: "Empréstimo",
    path: "/loans/{loanId}",
    params: [{ name: "loanId", in: "path", required: true }],
  },
  // ---- Categorias ----
  {
    id: "categories",
    group: "Categorias",
    label: "Categorias da Pluggy",
    path: "/categories",
    params: [],
    description: "Árvore de categorias (parentId) usada no fallback da categorização.",
  },
  {
    id: "category",
    group: "Categorias",
    label: "Categoria",
    path: "/categories/{categoryId}",
    params: [{ name: "categoryId", in: "path", required: true }],
  },
  {
    id: "category-rules",
    group: "Categorias",
    label: "Regras de categoria",
    path: "/categories/rules",
    params: [],
    description: "Regras de categorização cadastradas na Pluggy para o seu cliente.",
  },
  // ---- Webhooks ----
  {
    id: "webhooks",
    group: "Webhooks",
    label: "Webhooks cadastrados",
    path: "/webhooks",
    params: [],
  },
  {
    id: "webhook",
    group: "Webhooks",
    label: "Webhook",
    path: "/webhooks/{webhookId}",
    params: [{ name: "webhookId", in: "path", required: true }],
  },
];

export const CUSTOM_PRESET_ID = "custom";

export { nextCursor } from "./client";

export type ExplorerInput = {
  presetId: string;
  values: Record<string, string>;
  /** Só para o preset "custom": caminho livre, ex.: /items/abc?foo=bar */
  customPath?: string;
};

export type BuiltRequest = { path: string; query: Record<string, string> };

export class ExplorerInputError extends Error {}

/**
 * Monta path + query a partir do preset e dos valores digitados.
 * `defaults` preenche valores vazios (ex.: itemId vindo do env).
 */
export function buildRequest(
  input: ExplorerInput,
  defaults: Record<string, string | undefined> = {},
): BuiltRequest {
  if (input.presetId === CUSTOM_PRESET_ID) return parseCustomPath(input.customPath ?? "");

  const preset = PRESETS.find((p) => p.id === input.presetId);
  if (!preset) throw new ExplorerInputError(`Endpoint desconhecido: ${input.presetId}`);

  const value = (name: string) => (input.values[name] ?? "").trim() || defaults[name] || "";

  let path = preset.path;
  const query: Record<string, string> = {};
  for (const param of preset.params) {
    const v = value(param.name);
    if (param.in === "path") {
      if (!v) throw new ExplorerInputError(`Informe ${param.name}.`);
      path = path.replace(`{${param.name}}`, encodeURIComponent(v));
    } else if (v) {
      query[param.name] = v;
    } else if (param.required) {
      throw new ExplorerInputError(`Informe ${param.name}.`);
    }
  }
  return { path, query };
}

function parseCustomPath(raw: string): BuiltRequest {
  const text = raw.trim();
  if (!text.startsWith("/") || text.startsWith("//")) {
    throw new ExplorerInputError("O caminho deve começar com / (ex.: /items/<id>).");
  }
  if (/[\s\\]/.test(text) || text.includes("://")) {
    throw new ExplorerInputError("Caminho inválido.");
  }
  // Checa no texto original: o URL normaliza "/a/../b" para "/b".
  const rawPath = text.split(/[?#]/)[0];
  const segments = rawPath.split("/").map((s) => decodeURIComponentSafe(s));
  if (segments.some((s) => s === ".." || s === ".")) {
    throw new ExplorerInputError("Caminho inválido.");
  }
  const url = new URL(text, "https://pluggy.invalid");
  return { path: url.pathname, query: Object.fromEntries(url.searchParams) };
}

// ---------------------------------------------------------------------------
// Inventário de campos: ajuda a modelar o banco a partir das respostas reais.
// ---------------------------------------------------------------------------

export type FieldType = "string" | "date" | "number" | "boolean" | "null" | "object" | "array";

export type FieldInfo = {
  /** Ex.: `merchant.cnpj`, `paymentData.payer.documentNumber.value`, `tags[]` */
  path: string;
  types: FieldType[];
  /** Em quantos registros o campo aparece (mesmo que null). */
  present: number;
  /** Em quantos registros o campo é null. */
  nulls: number;
  example?: string;
};

export type ShapeReport = {
  /** Registros analisados (itens de `results` quando a resposta é paginada). */
  records: number;
  /** "results" quando analisou `body.results`, "array" ou "object". */
  source: "results" | "array" | "object";
  fields: FieldInfo[];
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;
const MAX_EXAMPLE = 80;

function typeOf(v: unknown): FieldType {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "string") return ISO_DATE.test(v) ? "date" : "string";
  if (typeof v === "number") return "number";
  if (typeof v === "boolean") return "boolean";
  return "object";
}

export function inferShape(body: unknown): ShapeReport {
  let records: unknown[];
  let source: ShapeReport["source"];
  if (isPlainObject(body) && Array.isArray(body.results)) {
    records = body.results;
    source = "results";
  } else if (Array.isArray(body)) {
    records = body;
    source = "array";
  } else {
    records = [body];
    source = "object";
  }

  type Acc = { types: Set<FieldType>; present: number; nulls: number; example?: string };
  const acc = new Map<string, Acc>();

  const visit = (value: unknown, path: string, seen: Set<string>) => {
    const t = typeOf(value);
    if (path) {
      let a = acc.get(path);
      if (!a) acc.set(path, (a = { types: new Set(), present: 0, nulls: 0 }));
      a.types.add(t);
      // Conta presença uma vez por registro (arrays visitam o mesmo path várias vezes).
      if (!seen.has(path)) {
        seen.add(path);
        a.present++;
        if (t === "null") a.nulls++;
      }
      if (a.example === undefined && t !== "null" && t !== "object" && t !== "array") {
        const s = String(value);
        a.example = s.length > MAX_EXAMPLE ? `${s.slice(0, MAX_EXAMPLE)}…` : s;
      }
    }
    if (t === "object") {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        visit(v, path ? `${path}.${k}` : k, seen);
      }
    } else if (t === "array") {
      for (const item of value as unknown[]) visit(item, `${path}[]`, seen);
    }
  };

  for (const record of records) visit(record, "", new Set());

  const fields = [...acc.entries()]
    .map(([path, a]) => ({
      path,
      types: [...a.types].sort(),
      present: a.present,
      nulls: a.nulls,
      example: a.example,
    }))
    .sort((x, y) => x.path.localeCompare(y.path));

  return { records: records.length, source, fields };
}

function decodeURIComponentSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
