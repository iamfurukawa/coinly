import type { Metadata } from "next";
import { ConnectWidget } from "./connect-widget";

export const metadata: Metadata = { title: "Conectar MeuPluggy · Coinly" };

export default function ConnectPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Conectar MeuPluggy</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Cria o item (a conexão) na Pluggy via widget Pluggy Connect e mostra o{" "}
          <code className="font-mono">itemId</code>.
        </p>
      </div>
      <ConnectWidget />
    </div>
  );
}
