"use server";

import { requireSession } from "@/lib/auth/session";
import { getPluggy, PluggyError } from "@/lib/pluggy";

export type ConnectTokenResult = { ok: true; token: string } | { ok: false; error: string };

/** Gera o connect token do widget. Com `itemId`, abre em modo de reconexão/atualização. */
export async function createConnectTokenAction(itemId?: string): Promise<ConnectTokenResult> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  const id = typeof itemId === "string" && itemId.trim() ? itemId.trim().slice(0, 64) : undefined;
  try {
    return { ok: true, token: await getPluggy().createConnectToken(id) };
  } catch (err) {
    if (err instanceof PluggyError) {
      return { ok: false, error: `${err.message}: ${JSON.stringify(err.body)}` };
    }
    if (err instanceof Error && err.message.startsWith("Variáveis de ambiente inválidas")) {
      return { ok: false, error: `${err.message}. Preencha as credenciais no .env.local.` };
    }
    console.error("[admin/pluggy/connect] erro inesperado", err);
    return { ok: false, error: "Erro inesperado (veja o log do servidor)." };
  }
}
