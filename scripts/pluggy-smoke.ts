/**
 * Smoke test dos presets do explorador contra a API real da Pluggy.
 * Só faz GET e só imprime status/contagens (nenhum dado financeiro).
 * Uso: npm run pluggy:smoke
 */
import { loadEnvConfig } from "@next/env";
import { PluggyClient, nextCursor } from "../src/lib/pluggy/client";
import { buildRequest, PRESETS } from "../src/lib/pluggy/explorer";

loadEnvConfig(process.cwd());

const { PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET, PLUGGY_ITEM_ID } = process.env;
if (!PLUGGY_CLIENT_ID || !PLUGGY_CLIENT_SECRET || !PLUGGY_ITEM_ID) {
  console.error("Defina PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_ID no .env.local");
  process.exit(1);
}

const client = new PluggyClient({ clientId: PLUGGY_CLIENT_ID, clientSecret: PLUGGY_CLIENT_SECRET });

type Obj = Record<string, unknown>;
const results = (body: unknown): Obj[] =>
  (typeof body === "object" && body && Array.isArray((body as Obj).results)
    ? (body as Obj).results
    : []) as Obj[];
const firstId = async (path: string, query: Record<string, string> = {}) =>
  results((await client.raw(path, query)).body)[0]?.id as string | undefined;

async function main() {
  const accounts = results((await client.raw("/accounts", { itemId: PLUGGY_ITEM_ID! })).body);
  const bank = accounts.find((a) => a.type === "BANK")?.id as string | undefined;
  const credit = accounts.find((a) => a.type === "CREDIT")?.id as string | undefined;

  const values: Record<string, string> = {
    itemId: PLUGGY_ITEM_ID!,
    connectorId: "200",
    accountId: bank ?? "",
  };
  values.transactionId = (await firstId("/v2/transactions", { accountId: bank ?? "" })) ?? "";
  values.billId = credit ? ((await firstId("/bills", { accountId: credit })) ?? "") : "";
  values.investmentId = (await firstId("/v2/investments", { itemId: PLUGGY_ITEM_ID! })) ?? "";
  values.categoryId = (await firstId("/categories")) ?? "";
  values.consentId = (await firstId("/consents", { itemId: PLUGGY_ITEM_ID! })) ?? "";
  values.loanId = (await firstId("/loans", { itemId: PLUGGY_ITEM_ID! })) ?? "";
  values.webhookId = (await firstId("/webhooks")) ?? "";

  for (const p of PRESETS) {
    const v = { ...values };
    if (p.id === "bills" || p.id === "bill") v.accountId = credit ?? "";
    let line: string;
    try {
      const { path, query } = buildRequest({ presetId: p.id, values: v });
      const res = await client.raw(path, query);
      const n = results(res.body).length;
      const extra = res.ok
        ? n
          ? `${n} resultados${nextCursor(res.body) ? " (+ próxima página)" : ""}`
          : "objeto"
        : String((res.body as Obj)?.message ?? "").slice(0, 70);
      line = `${String(res.status).padEnd(4)} ${p.group} › ${p.label}  [${extra}]`;
    } catch (err) {
      line = `—    ${p.group} › ${p.label}  [pulado: ${(err as Error).message}]`;
    }
    console.log(line);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
