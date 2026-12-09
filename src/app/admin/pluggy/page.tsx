import type { Metadata } from "next";
import Link from "next/link";
import { PluggyExplorer } from "./explorer";

export const metadata: Metadata = { title: "Explorador Pluggy · Coinly" };

export default function PluggyExplorerPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight">Explorador da API Pluggy</h1>
          <Link href="/admin/pluggy/connect" className="text-sm underline underline-offset-4">
            Conectar / reconectar MeuPluggy →
          </Link>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Faça requisições GET e veja as respostas reais para modelar o banco. Os dados são seus e
          sensíveis: não commite JSONs baixados.
        </p>
      </div>
      <PluggyExplorer />
    </div>
  );
}
