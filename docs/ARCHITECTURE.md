# Arquitetura

## Visão geral

```
            ┌────────────── Vercel ──────────────┐
 Pluggy ───▶│ POST /api/webhooks/pluggy           │
 (webhook)  │ POST /api/sync  (backfill/incr.)    │
            │ Cron diário (resync N dias)         │──────▶  Postgres (Raspberry, casa)
 Eu ───────▶│ Dashboard (Next.js, auth)           │         via TLS (Cloudflare Tunnel / IP público)
            └────────────────────────────────────┘

 (backlog) Monitor externo ──▶ /api/health ──▶ Telegram / Discord
```

## Stack

- **Next.js (App Router) + TypeScript** na Vercel
- **Drizzle ORM** + `postgres`/`pg` driver
- **Postgres** na Raspberry
- **Vitest** para testes
- Gráficos: Recharts ou Tremor
- Auth: Auth.js (allowlist do meu e-mail) ou senha + middleware

## Conectividade Vercel → Raspberry (D10 / Q4)

> **Situação atual:** a Raspberry já roda Cloudflare Tunnel e tem IP público, então conectividade **não é bloqueio**.
> Falta só validar o caminho que o app vai usar e garantir TLS + usuário com privilégio mínimo.
> As opções abaixo ficam como referência.

A Vercel roda funções serverless com IPs dinâmicos (IP fixo só em planos pagos), então o banco
precisa ser alcançável pela internet de forma segura. Duas opções:

### Opção A — Port-forward do Postgres com TLS (mais simples)

- Abrir a porta (de preferência não-padrão) no roteador → Raspberry.
- **TLS obrigatório** (`sslmode=verify-full`, certificado válido, ex.: Let's Encrypt via DNS challenge).
- `pg_hba.conf` só com `hostssl` + `scram-sha-256`; usuário dedicado do app com privilégios mínimos.
- **DDNS** (ex.: Cloudflare API) já que o IP de casa muda.
- **PgBouncer** na Raspberry (modo transaction) para aguentar várias conexões de funções serverless.
- Drizzle conecta normalmente via TCP.

### Opção B — Proxy HTTP/WebSocket via Cloudflare Tunnel (sem porta aberta)

- Cloudflare Tunnel não expõe TCP puro para clientes sem `cloudflared` (caso da Vercel),
  mas expõe HTTP/WebSocket.
- Rodar na Raspberry um proxy WebSocket→Postgres (ex.: o `wsproxy` usado pelo driver serverless da Neon)
  e usar `@neondatabase/serverless` + `drizzle-orm/neon-serverless` apontando para ele.
- Proteger com Cloudflare Access (service token).
- Mais seguro (nada aberto no roteador), porém mais peças. **Validar com um PoC antes de decidir.**

> Recomendação: começar com **A** (rápida de validar) e avaliar **B** se não quiser porta aberta.
> O código do app muda pouco entre as duas (só o driver do Drizzle).

## Resiliência: e se a Raspberry cair?

Princípio (D7): **a Pluggy guarda os dados**; nosso banco é uma cópia. Perder um webhook não perde dado —
só atrasa. Então a recuperação é sempre "re-sincronizar o período que faltou".

### Mecanismo

1. Cada item tem `last_successful_sync_at` **no próprio banco**. Não é preciso registrar "quando começou
   a falha" em outro lugar: se o banco estava fora, o último sync bem-sucedido já marca o ponto de retomada.
2. **Webhook com banco fora**: responde `5xx` → Pluggy tenta reenviar (retentativas limitadas). Se esgotar,
   tudo bem: o passo 4 cobre.
3. Falha fica registrada nos logs da Vercel (log estruturado). Alertas ativos estão no backlog (D8).
4. **Recuperação**: quando o banco volta, roda sync incremental de `last_successful_sync_at - margem`
   (ex.: 3 dias) até hoje, para cada item. No MVP é **manual** (botão / `POST /api/sync?mode=recover`);
   o cron diário de resync também cobre. Recuperação automática fica no backlog.
5. **Transações removidas**: no resync por período, ids que existem no banco mas não vieram da API naquele
   período → marcar como removidas (soft delete).

### Opcional (se quisermos zero dependência de retentativa da Pluggy)

- Bufferizar webhooks numa fila externa grátis (ex.: Upstash QStash/Redis) e processar quando o banco voltar.
  Provavelmente desnecessário dado o mecanismo acima.

### Dashboard com banco fora

- Página de erro amigável ("banco indisponível desde …" quando der para saber) em vez de quebrar.
- Futuro: snapshot em cache do último resumo mensal.

## Alertas (backlog — fora do MVP, D8)

A Vercel tem logs/observability, mas alertas configuráveis sobre falhas de dependência não são o forte dela
(e variam por plano). Mais simples e confiável:

1. **`GET /api/health`** → testa `SELECT 1` no banco e retorna 200/503 (+ idade do último sync).
2. **Monitor externo** (UptimeRobot, Better Stack ou Healthchecks.io — todos com free tier) chamando
   `/api/health` a cada ~5 min, alertando por e-mail/Telegram quando cair **e quando voltar**.
3. **Alerta no próprio app**: quando o webhook/sync falhar por banco indisponível, envia mensagem para um
   bot do Telegram ou webhook do Discord (sem estado → pode repetir; aceitável, ou deduplicar em memória/KV).
4. Quando o monitor avisar que voltou → rodar a recuperação (manual ou automática, ver acima).

Observação: no plano **Hobby** da Vercel, cron roda no máximo 1x/dia. Para checagens frequentes,
o monitor externo (ou GitHub Actions agendado) faz o papel de "cron".

> Não hospedar o alerta (ex.: ntfy) na Raspberry — se ela cair, o alerta cai junto.

## Ambiente local (D11)

O Drizzle tem schemas **por dialeto** (`pg-core` vs `sqlite-core`): o mesmo schema não roda em SQLite e
Postgres. Como produção é Postgres (e vamos usar `jsonb`, window functions, `numeric`), o local também é
Postgres, via **Docker**:

- **Dev**: `docker compose` com Postgres (mesma major version da Raspberry).
- **Testes**: banco de teste separado no mesmo compose (ex.: `coinly_test`), migrations aplicadas antes da suíte.
- **Migração para a Raspberry**: aplicar as mesmas migrations do Drizzle (`drizzle-kit migrate`) e:
  - dados: `pg_dump` local → `pg_restore` na Raspberry, **ou**
  - simplesmente rodar o backfill da Pluggy de novo lá (os dados vêm da Pluggy). Só regras/categorizações
    manuais precisam ser migradas — o dump cobre isso.

## Segurança

- Secrets só em env (Vercel / `.env.local`); `.env*` no `.gitignore`.
- Webhook valida header secreto configurado no cadastro do webhook na Pluggy.
- App inteiro atrás de auth (dados financeiros).
- Usuário do banco com privilégios mínimos; TLS obrigatório.
