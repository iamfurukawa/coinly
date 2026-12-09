/**
 * Levanta a ESTRUTURA dos dados reais da Pluggy para apoiar a modelagem do banco.
 * Imprime: campos (tipo, % de presença, % null) e a distribuição de campos categóricos
 * (poucos valores distintos). NÃO imprime valores, descrições ou nomes.
 * Uso: npm run pluggy:inspect [-- --max-pages=N]
 */
import { loadEnvConfig } from "@next/env";
import { PluggyClient } from "../src/lib/pluggy/client";
import { inferShape } from "../src/lib/pluggy/explorer";

loadEnvConfig(process.cwd());

const { PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET, PLUGGY_ITEM_ID } = process.env;
if (!PLUGGY_CLIENT_ID || !PLUGGY_CLIENT_SECRET || !PLUGGY_ITEM_ID) {
  console.error("Defina PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_ID no .env.local");
  process.exit(1);
}
const maxPages = Number(
  process.argv.find((a) => a.startsWith("--max-pages="))?.split("=")[1] ?? 20,
);

const client = new PluggyClient({ clientId: PLUGGY_CLIENT_ID, clientSecret: PLUGGY_CLIENT_SECRET });
type Obj = Record<string, unknown>;

/** Campos cujos valores são enumerações (seguros para imprimir). */
const ENUM_HINT =
  /(^|\.)(type|subtype|status|executionStatus|category|categoryId|operationType|currencyCode|providerCategoryId|paymentMethod|referenceNumber_never|transferType|issuer|level|brand|installmentNumber|totalInstallments|ownership|role|purpose|connector\.name)$/;
const MAX_DISTINCT = 40;

async function collectCursor(path: string, query: Record<string, string>): Promise<Obj[]> {
  const out: Obj[] = [];
  let after: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const res = await client.request<{ results: Obj[]; next: string | null }>(path, {
      ...query,
      after,
    });
    out.push(...res.results);
    const next = res.next
      ? new URLSearchParams(res.next.split("?")[1] ?? res.next).get("after")
      : null;
    if (!next) break;
    after = next;
  }
  return out;
}

async function collectPages(path: string, query: Record<string, string>): Promise<Obj[]> {
  const out: Obj[] = [];
  for await (const r of client.paginate<Obj>(path, query)) out.push(r);
  return out;
}

function enumerate(records: Obj[]) {
  const counts = new Map<string, Map<string, number>>();
  const walk = (v: unknown, path: string) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [k, x] of Object.entries(v as Obj)) walk(x, path ? `${path}.${k}` : k);
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x, `${path}[]`);
    } else if (ENUM_HINT.test(path)) {
      const m = counts.get(path) ?? new Map<string, number>();
      const key = v === null || v === undefined ? "∅" : String(v);
      m.set(key, (m.get(key) ?? 0) + 1);
      counts.set(path, m);
    }
  };
  for (const r of records) walk(r, "");
  return counts;
}

function report(title: string, records: Obj[]) {
  console.log(`\n## ${title} — ${records.length} registros`);
  if (!records.length) return;
  const { fields } = inferShape(records);
  for (const f of fields) {
    const pct = Math.round((f.present / records.length) * 100);
    const nulls = f.nulls ? ` null=${Math.round((f.nulls / records.length) * 100)}%` : "";
    console.log(
      `  ${f.path.padEnd(58)} ${f.types.join("|").padEnd(18)} ${String(pct).padStart(3)}%${nulls}`,
    );
  }
  const enums = enumerate(records);
  for (const [path, m] of enums) {
    if (m.size > MAX_DISTINCT) {
      console.log(`  · ${path}: ${m.size} valores distintos`);
      continue;
    }
    const top = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}=${n}`);
    console.log(`  · ${path}: ${top.join(", ")}`);
  }
}

async function main() {
  const item = await client.getItem(PLUGGY_ITEM_ID!);
  report("Item", [item as Obj]);

  const accounts = (await collectPages("/accounts", { itemId: PLUGGY_ITEM_ID! })) as Obj[];
  report("Contas", accounts);

  for (const acc of accounts) {
    const txs = await collectCursor("/v2/transactions", { accountId: String(acc.id) });
    const dates = txs.map((t) => String(t.date)).sort();
    console.log(
      `\n# Conta ${acc.type}/${acc.subtype}: período ${dates[0]?.slice(0, 10)} → ${dates.at(-1)?.slice(0, 10)}`,
    );
    report(`Transações (${acc.type})`, txs);
    if (acc.type === "CREDIT") {
      report("Faturas", await collectPages("/bills", { accountId: String(acc.id) }));
    }
  }

  const investments = await collectCursor("/v2/investments", { itemId: PLUGGY_ITEM_ID! });
  report("Investimentos", investments);
  const invTxs: Obj[] = [];
  for (const inv of investments.slice(0, 30)) {
    invTxs.push(...(await collectCursor(`/v2/investments/${inv.id}/transactions`, {})));
  }
  report("Movimentações de investimento (até 30 investimentos)", invTxs);

  report("Categorias Pluggy", await collectPages("/categories", {}));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
