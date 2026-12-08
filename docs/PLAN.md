# Plano do MVP

## Objetivo

Visualizar meus dados financeiros **categorizados e agregados**:

- Importar tudo que a Pluggy disponibiliza no setup inicial (backfill).
- Manter atualizado via **webhooks** da Pluggy.
- Categorizar com **regras próprias** (fallback para a categoria da Pluggy).
- Ver, por mês: **ganhos vs gastos** (excluindo o que saiu da reserva) e o **acumulado** mês a mês.

Fora do MVP: orçamento por categoria, evolução de investimentos, projeções, multiusuário.

## Decisões tomadas

| # | Decisão | Detalhe |
|---|---|---|
| D1 | Next.js (App Router, TS) na **Vercel** | Front + API (webhook, sync, cron) no mesmo repo. Migrar de host no futuro se necessário. |
| D2 | **Postgres self-hosted na Raspberry** | Ver [ARCHITECTURE.md](./ARCHITECTURE.md) para conectividade e plano de falha. |
| D3 | **Drizzle ORM** | Desenvolvimento/testes locais em Postgres (Docker ou PGlite), **não** SQLite. |
| D4 | Categorização própria por **regras** (contains/equals/regex em descrição, merchant, documento, etc.) | Sem match → mantém categoria da Pluggy. Ver [CATEGORIZATION.md](./CATEGORIZATION.md). |
| D5 | **Pagamento de fatura do cartão = ignorado** | Evita contar em dobro (compras no cartão + pagamento da fatura). |
| D6 | Rendimento de CDB: **lançamento manual** por enquanto | Revisitar depois. |
| D7 | Pluggy é a **fonte da verdade** dos dados brutos | Webhook é só gatilho; sempre dá para re-sincronizar por período. Isso é a base do plano de recuperação. |
| D8 | Alertas próprios (Telegram/Discord) + monitor externo de uptime | Vercel não é o lugar certo para alertar sobre o banco. Ver ARCHITECTURE.md. |
| D9 | Modelo de dados será **validado em detalhe** após a primeira integração | Rascunho em [DATA-MODEL.md](./DATA-MODEL.md). |

## Fases

### Fase 0 — Fundação
- [ ] Next.js + TypeScript + ESLint/Prettier
- [ ] Drizzle + Postgres local (docker compose) + migrations versionadas
- [ ] Testes (Vitest) com PGlite ou Postgres de teste
- [ ] Auth restrita a mim (Auth.js com allowlist de e-mail, ou senha + middleware)
- [ ] Client Pluggy (auth com `clientId/clientSecret`, cache/renovação do `apiKey`)
- [ ] `.env.example` (sem secrets no repo)

### Fase 1 — Carga inicial (backfill)
- [ ] Sync de um item MeuPluggy: contas, transações (todo histórico disponível), faturas, investimentos
- [ ] Upsert idempotente pelo id da Pluggy; guardar payload bruto (`jsonb`)
- [ ] Registrar `last_successful_sync_at` por item
- [ ] **Explorar os dados reais**: categorias da Pluggy (`/categories`), formato de descrição, `merchant`,
      `paymentData` (PIX), como aparecem fatura e reserva → responder perguntas em aberto
- [ ] **Revisão detalhada do modelo de dados** (D9)

### Fase 2 — Webhook + resiliência
- [ ] `POST /api/webhooks/pluggy`: valida header secreto → grava evento → responde 2xx rápido → processa
- [ ] Sync incremental a partir de `last_successful_sync_at` (com margem), incluindo detecção de removidas
- [ ] `GET /api/health` (checa banco) + monitor externo + alerta (Telegram/Discord)
- [ ] Rotina de recuperação: quando o banco volta, sincroniza desde o último sync bem-sucedido
- [ ] Cron diário de segurança (resync dos últimos N dias)

### Fase 3 — Categorização
- [ ] Seed das minhas categorias (fixos, ganhos, variáveis)
- [ ] Motor de regras (prioridade, first-match, regex) + reaplicação retroativa
- [ ] Inbox de transações sem regra → categorizar manualmente / "criar regra a partir desta"
- [ ] Flags: `from_reserve`, `ignored`
- [ ] Reembolsos (vínculo pagamento ↔ reembolso) — ver CATEGORIZATION.md

### Fase 4 — Dashboard
- [ ] Mensal: ganhos vs gastos (sem reserva), saldo e acumulado (tabela + gráfico)
- [ ] Quebra por categoria no mês
- [ ] Lista de transações com filtros e edição de categoria/flags
- [ ] Aviso visual quando o banco estiver fora / dados desatualizados

## Perguntas em aberto

| # | Pergunta | Quando responder |
|---|---|---|
| Q1 | Compra no cartão conta no mês da compra ou no mês da fatura? | Fase 1 (ver dados) |
| Q2 | Como a Pluggy classifica/expõe a reserva (conta, investimento, transferência)? Dá para detectar resgate automaticamente? | Fase 1 |
| Q3 | Reembolso: vínculo explícito, categoria "reembolso" ou ambos? (proposta em CATEGORIZATION.md) | Fase 3 |
| Q4 | Conectividade Vercel → Raspberry: port-forward com TLS vs. proxy via Cloudflare Tunnel (ver ARCHITECTURE.md) | Antes do deploy |
| Q5 | Canal de alerta: Telegram, Discord ou e-mail? | Fase 2 |
| Q6 | Plano Vercel: Hobby (cron só 1x/dia) é suficiente com monitor externo? | Fase 2 |
