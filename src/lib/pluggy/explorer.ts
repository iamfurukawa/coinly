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

/** Usado quando o campo itemId fica vazio. */
export const ITEM_ID_FROM_ENV_HINT = "vazio = PLUGGY_ITEM_ID do .env";

export const PRESETS: Preset[] = [
  {
    id: "item",
    label: "Item",
    path: "/items/{itemId}",
    params: [{ name: "itemId", in: "path", hint: ITEM_ID_FROM_ENV_HINT }],
    description: "Status da conexão, conector, última atualização.",
  },
  {
    id: "accounts",
    label: "Contas do item",
    path: "/accounts",
    params: [
      { name: "itemId", in: "query", hint: ITEM_ID_FROM_ENV_HINT },
      { name: "type", in: "query", placeholder: "BANK | CREDIT" },
    ],
    description: "Contas correntes, cartões de crédito etc. Pegue os accountId daqui.",
  },
  {
    id: "account",
    label: "Conta",
    path: "/accounts/{accountId}",
    params: [{ name: "accountId", in: "path", required: true }],
  },
  {
    id: "transactions",
    label: "Transações da conta",
    path: "/transactions",
    params: [
      { name: "accountId", in: "query", required: true },
      { name: "from", in: "query", placeholder: "AAAA-MM-DD" },
      { name: "to", in: "query", placeholder: "AAAA-MM-DD" },
      ...page,
    ],
    description: "Paginado. Veja categoria, merchant, paymentData, creditCardMetadata…",
  },
  {
    id: "transaction",
    label: "Transação",
    path: "/transactions/{transactionId}",
    params: [{ name: "transactionId", in: "path", required: true }],
  },
  {
    id: "bills",
    label: "Faturas do cartão",
    path: "/bills",
    params: [{ name: "accountId", in: "query", required: true, hint: "conta do tipo CREDIT" }],
  },
  {
    id: "investments",
    label: "Investimentos do item",
    path: "/investments",
    params: [{ name: "itemId", in: "query", hint: ITEM_ID_FROM_ENV_HINT }, ...page],
  },
  {
    id: "investment-transactions",
    label: "Movimentações do investimento",
    path: "/investments/{investmentId}/transactions",
    params: [{ name: "investmentId", in: "path", required: true }, ...page],
  },
  {
    id: "identity",
    label: "Identidade do titular",
    path: "/identity",
    params: [{ name: "itemId", in: "query", hint: ITEM_ID_FROM_ENV_HINT }],
  },
  {
    id: "loans",
    label: "Empréstimos",
    path: "/loans",
    params: [{ name: "itemId", in: "query", hint: ITEM_ID_FROM_ENV_HINT }],
  },
  {
    id: "categories",
    label: "Categorias da Pluggy",
    path: "/categories",
    params: [],
    description: "Árvore de categorias (parentId) usada no fallback da categorização.",
  },
  {
    id: "category",
    label: "Categoria",
    path: "/categories/{categoryId}",
    params: [{ name: "categoryId", in: "path", required: true }],
  },
  {
    id: "connector",
    label: "Conector",
    path: "/connectors/{connectorId}",
    params: [{ name: "connectorId", in: "path", required: true, hint: "item.connector.id" }],
  },
  {
    id: "webhooks",
    label: "Webhooks cadastrados",
    path: "/webhooks",
    params: [],
  },
];

export const CUSTOM_PRESET_ID = "custom";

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
