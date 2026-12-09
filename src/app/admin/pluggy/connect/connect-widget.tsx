"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, useTransition } from "react";
import { createConnectTokenAction } from "./actions";

// O widget usa window/document: carrega só no navegador.
const PluggyConnect = dynamic(() => import("react-pluggy-connect").then((m) => m.PluggyConnect), {
  ssr: false,
});

/** Id do conector MeuPluggy na Pluggy (confirmado via GET /connectors?name=MeuPluggy). */
const MEU_PLUGGY_CONNECTOR_ID = 200;

type Connected = { id: string; status?: string; connector?: string };

export function ConnectWidget() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updateItemId, setUpdateItemId] = useState("");
  const [connected, setConnected] = useState<Connected | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const open = () => {
    setError(null);
    startTransition(async () => {
      const res = await createConnectTokenAction(updateItemId || undefined);
      if (res.ok) setToken(res.token);
      else setError(res.error);
    });
  };

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
        <li>
          Em{" "}
          <a href="https://meu.pluggy.ai" target="_blank" rel="noreferrer" className="underline">
            meu.pluggy.ai
          </a>{" "}
          , conecte seus bancos (se ainda não fez).
        </li>
        <li>Clique em &quot;Abrir Pluggy Connect&quot; e faça login com sua conta MeuPluggy.</li>
        <li>Autorize o compartilhamento. No fim, o id do item aparece aqui.</li>
      </ol>

      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Reconectar item existente (opcional)
          <input
            value={updateItemId}
            onChange={(e) => setUpdateItemId(e.target.value)}
            placeholder="vazio = nova conexão"
            className="rounded-md border border-zinc-300 bg-transparent px-2.5 py-1.5 font-mono text-sm dark:border-zinc-700"
            spellCheck={false}
          />
        </label>
        <button
          type="button"
          onClick={open}
          disabled={pending || token !== null}
          className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60"
        >
          {pending ? "Gerando token…" : "Abrir Pluggy Connect"}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {connected && (
        <div className="flex flex-col gap-3 rounded-md border border-emerald-300 bg-emerald-50 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950">
          <p className="font-medium text-emerald-900 dark:text-emerald-200">
            Conectado{connected.connector ? ` (${connected.connector})` : ""}
            {connected.status ? ` · status ${connected.status}` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-white px-2 py-1 font-mono dark:bg-black">
              {connected.id}
            </code>
            <button
              type="button"
              onClick={() => copy(connected.id)}
              className="text-xs underline underline-offset-4"
            >
              {copied ? "Copiado!" : "Copiar"}
            </button>
          </div>
          <p className="text-emerald-900 dark:text-emerald-200">
            Coloque em <code className="font-mono">PLUGGY_ITEM_ID</code> no{" "}
            <code className="font-mono">.env.local</code> (o servidor recarrega sozinho) e use o{" "}
            <Link href="/admin/pluggy" className="underline">
              explorador
            </Link>
            . A primeira sincronização pode levar alguns minutos: acompanhe o status em
            &quot;Item&quot;.
          </p>
        </div>
      )}

      {token && (
        <PluggyConnect
          connectToken={token}
          connectorIds={updateItemId ? undefined : [MEU_PLUGGY_CONNECTOR_ID]}
          updateItem={updateItemId || undefined}
          language="pt"
          onSuccess={({ item }) =>
            setConnected({ id: item.id, status: item.status, connector: item.connector?.name })
          }
          onError={(err) => setError(`Pluggy Connect: ${err.message}`)}
          onLoadError={(err) => setError(`Não foi possível carregar o widget: ${err.message}`)}
          onClose={() => setToken(null)}
        />
      )}
    </div>
  );
}
