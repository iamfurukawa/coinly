import Link from "next/link";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6">
      <nav className="flex items-center gap-4 text-sm">
        <Link href="/" className="font-semibold">
          Coinly
        </Link>
        <span className="text-zinc-400">/</span>
        <Link href="/admin" className="text-zinc-600 dark:text-zinc-400">
          Admin
        </Link>
      </nav>
      {children}
    </div>
  );
}
