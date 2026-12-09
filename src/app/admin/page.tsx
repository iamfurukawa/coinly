import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Admin · Coinly" };

const tools = [
  {
    href: "/admin/pluggy/connect",
    title: "Conectar MeuPluggy",
    description: "Abre o Pluggy Connect para criar (ou reconectar) o item e obter o itemId.",
  },
  {
    href: "/admin/pluggy",
    title: "Explorador da API Pluggy",
    description: "Requisições GET na Pluggy com resposta formatada e inventário de campos.",
  },
];

export default function AdminPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold tracking-tight">Admin</h1>
      <ul className="grid gap-3 sm:grid-cols-2">
        {tools.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              className="flex h-full flex-col gap-1 rounded-md border border-zinc-200 p-4 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
            >
              <span className="font-medium">{t.title}</span>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{t.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
