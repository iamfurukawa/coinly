@AGENTS.md

# Coinly

- Planejamento e decisões: `docs/PLAN.md` (fases, D1..Dn). Atualize o checklist ao concluir itens.
- Next.js 16: `middleware` virou `src/proxy.ts`; `cacheComponents` está ligado. Consulte
  `node_modules/next/dist/docs/` antes de usar APIs do Next.
- Banco: Postgres via Drizzle. Mudou `src/db/schema.ts` → `npm run db:generate` e commite a migration.
  Nunca SQLite. Valores monetários em `numeric`, nunca float.
- Transações vindas da Pluggy nunca são deletadas: `hidden_at` (ocultada por mim) / `deleted_at` (removida
  na Pluggy). Campos editados por mim não são sobrescritos pelo sync.
- Antes de commitar: `npm run lint && npm run typecheck && npm test` (e `npm run test:integration` com o
  Docker no ar quando mexer no banco).
