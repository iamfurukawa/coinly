"use server";

import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { getPluggy, PluggyError } from "@/lib/pluggy";
import { buildRequest, ExplorerInputError } from "@/lib/pluggy/explorer";

export type ExplorerResult =
  | { ok: true; status: number; url: string; durationMs: number; body: unknown }
  | { ok: false; error: string };

const inputSchema = z.object({
  presetId: z.string().min(1).max(64),
  values: z.record(z.string().max(64), z.string().max(512)),
  customPath: z.string().max(2048).optional(),
});

/** Executa um GET na Pluggy pelo explorador. Nunca lança: erros viram `{ ok: false }`. */
export async function runPluggyRequest(raw: unknown): Promise<ExplorerResult> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Entrada inválida." };

  try {
    const { path, query } = buildRequest(parsed.data, { itemId: process.env.PLUGGY_ITEM_ID });
    const res = await getPluggy().raw(path, query);
    return {
      ok: true,
      status: res.status,
      url: res.url,
      durationMs: res.durationMs,
      body: res.body,
    };
  } catch (err) {
    if (err instanceof ExplorerInputError) return { ok: false, error: err.message };
    if (err instanceof PluggyError) {
      return { ok: false, error: `${err.message}: ${JSON.stringify(err.body)}` };
    }
    if (err instanceof Error && err.message.startsWith("Variáveis de ambiente inválidas")) {
      return {
        ok: false,
        error: `${err.message}. Preencha as credenciais da Pluggy no .env.local.`,
      };
    }
    console.error("[admin/pluggy] erro inesperado", err);
    return { ok: false, error: "Erro inesperado ao chamar a Pluggy (veja o log do servidor)." };
  }
}
