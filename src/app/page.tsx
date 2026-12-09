import Link from "next/link";
import { logout } from "./login/actions";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Coinly</h1>
        <form action={logout}>
          <button type="submit" className="text-sm underline underline-offset-4">
            Sair
          </button>
        </form>
      </header>
      <p className="text-zinc-600 dark:text-zinc-400">
        Fase 0 concluída. O dashboard chega na Fase 4.
      </p>
      <Link href="/admin/pluggy" className="text-sm underline underline-offset-4">
        Abrir o explorador da API Pluggy →
      </Link>
    </main>
  );
}
