# Coinly

App pessoal de finanças: importa dados do **MeuPluggy** (API Pluggy), categoriza do meu jeito e mostra
ganhos vs gastos por mês e o acumulado. Planejamento em [`docs/`](./docs/README.md).

**Stack:** Next.js 16 (App Router) · TypeScript · Drizzle ORM · Postgres · Vitest · Tailwind.
Deploy na Vercel; Postgres self-hosted na Raspberry.

## Setup local

Pré-requisitos: Node 24+, Docker.

```bash
npm install
cp .env.example .env.local        # preencha os valores (veja abaixo)
npm run db:up                     # Postgres em Docker na porta 5433 (+ banco coinly_test)
npm run db:migrate                # aplica as migrations
npm run dev                       # http://localhost:3000
```

### Variáveis de ambiente

| Variável                                   | Como obter                                                    |
| ------------------------------------------ | ------------------------------------------------------------- |
| `DATABASE_URL` / `DATABASE_URL_TEST`       | Já vêm prontas no `.env.example` para o Docker local          |
| `SESSION_SECRET`                           | `openssl rand -base64 32`                                     |
| `AUTH_PASSWORD_HASH`                       | `npm run auth:hash -- 'sua-senha'` (use aspas simples no env) |
| `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` | Dashboard da Pluggy                                           |
| `PLUGGY_ITEM_ID`                           | Item do MeuPluggy criado no dashboard da Pluggy               |

## Scripts

| Script                      | O que faz                                                |
| --------------------------- | -------------------------------------------------------- |
| `npm run dev` / `build`     | Next.js dev / build de produção                          |
| `npm run lint`              | ESLint (com Prettier integrado)                          |
| `npm run typecheck`         | Gera tipos de rota do Next e roda `tsc`                  |
| `npm run format`            | Prettier                                                 |
| `npm test`                  | Testes unitários (sem banco/rede)                        |
| `npm run test:integration`  | Testes contra o Postgres do Docker (`DATABASE_URL_TEST`) |
| `npm run db:up` / `db:down` | Sobe/derruba o Postgres local                            |
| `npm run db:generate`       | Gera migration a partir de `src/db/schema.ts`            |
| `npm run db:migrate`        | Aplica migrations em `DATABASE_URL`                      |
| `npm run db:studio`         | Drizzle Studio                                           |
| `npm run auth:hash`         | Gera o hash da senha de login                            |

## Estrutura

```
src/
  app/            # rotas (login, dashboard)
  proxy.ts        # checagem otimista de sessão (Next 16: antigo middleware)
  env.ts          # variáveis de ambiente validadas (zod)
  db/             # schema, client e migrator do Drizzle
  lib/auth/       # senha (scrypt), token de sessão (JWT), cookies
  lib/pluggy/     # client da API Pluggy (cache de apiKey, paginação)
drizzle/          # migrations SQL geradas
tests/integration # testes que usam o Postgres
docs/             # planejamento
```

## Auth

App de um usuário só: login por senha (hash scrypt no env) → cookie httpOnly com JWT assinado.
O `proxy.ts` redireciona para `/login` (ou responde 401 em `/api/*`); `/api/webhooks/*` fica público
porque terá autenticação própria (header secreto). Leitura/escrita de dados deve chamar
`requireSession()` (`src/lib/auth/session.ts`).
