# Plano do MVP

## Objetivo

Visualizar meus dados financeiros **categorizados e agregados**:

- Importar tudo que a Pluggy disponibiliza no setup inicial (backfill).
- Manter atualizado via **webhooks** da Pluggy.
- Categorizar com **regras próprias** (fallback para a categoria da Pluggy).
- Ver, por mês: **ganhos vs gastos** (excluindo o que saiu da reserva) e o **acumulado** mês a mês.

Fora do MVP: orçamento por categoria, evolução de investimentos, projeções, multiusuário.

## Decisões tomadas

| #   | Decisão                                                                                              | Detalhe                                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| D1  | Next.js (App Router, TS) na **Vercel**                                                               | Front + API (webhook, sync, cron) no mesmo repo. Migrar de host no futuro se necessário.                                   |
| D2  | **Postgres self-hosted na Raspberry**                                                                | Ver [ARCHITECTURE.md](./ARCHITECTURE.md) para conectividade e plano de falha.                                              |
| D3  | **Drizzle ORM**                                                                                      | Desenvolvimento/testes locais em Postgres (Docker), **não** SQLite.                                                        |
| D4  | Categorização própria por **regras** (contains/equals/regex em descrição, merchant, documento, etc.) | Sem match → mantém categoria da Pluggy. Ver [CATEGORIZATION.md](./CATEGORIZATION.md).                                      |
| D5  | **Pagamento de fatura do cartão = ignorado**                                                         | Evita contar em dobro (compras no cartão + pagamento da fatura).                                                           |
| D6  | Rendimento de CDB: **lançamento manual** por enquanto                                                | Revisitar depois.                                                                                                          |
| D7  | Pluggy é a **fonte da verdade** dos dados brutos                                                     | Webhook é só gatilho; sempre dá para re-sincronizar por período. Isso é a base do plano de recuperação.                    |
| D8  | **Sem alertas no MVP**                                                                               | Monitor/alertas vão para o backlog. A recuperação (resync desde o último sync ok) continua no MVP.                         |
| D9  | Modelo de dados será **validado em detalhe** após a primeira integração                              | Rascunho em [DATA-MODEL.md](./DATA-MODEL.md).                                                                              |
| D10 | Conectividade: Raspberry já exposta (Cloudflare Tunnel + IP público)                                 | Não é bloqueio. Garantir TLS + usuário com privilégio mínimo.                                                              |
| D11 | Dev e testes com **Postgres em Docker**                                                              | Mesma major version da Raspberry. Sem SQLite/PGlite.                                                                       |
| D12 | **Transação "apagada" por mim = oculta**, nunca removida                                             | Sync não recria nem reexibe; fica fora dos cálculos. Edições minhas não são sobrescritas pelo sync. Ver CATEGORIZATION.md. |
| D13 | Regras **simples** no MVP                                                                            | 1 condição (campo + equals/contains/regex) → categoria. Regras avançadas no backlog.                                       |

## Fases

### Fase 0 — Fundação

- [x] Next.js 16 + TypeScript + ESLint/Prettier
- [x] Drizzle + Postgres local (docker compose) + migrations versionadas
- [x] Testes (Vitest): unitários + integração contra Postgres de teste no docker compose
- [x] Auth restrita a mim: senha (hash scrypt no env) + sessão JWT em cookie + `proxy.ts`
- [x] Client Pluggy (auth com `clientId/clientSecret`, cache/renovação do `apiKey`, retry em 401, paginação)
- [x] `.env.example` (sem secrets no repo)
- [ ] Testar login no navegador e com credenciais reais da Pluggy (manual)

### Fase 0.5 — Explorador da API Pluggy (`/admin/pluggy`)

Ferramenta interna para fazer requisições reais e modelar o banco a partir das respostas.

- [x] Endpoints pré-configurados (item, contas, transações, faturas, investimentos, categorias…) + caminho livre
- [x] Somente GET; caminho validado (sem `..`, sem host externo); protegido por sessão
- [x] Resposta formatada (status, tempo, paginação), copiar/baixar JSON, histórico da sessão
- [x] Inventário de campos (tipo, presença, nulls, exemplo) para apoiar o DATA-MODEL
- [ ] Explorar meus dados reais e anotar achados (Q1, Q2, Q5, como aparece fatura/reserva/PIX)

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
- [ ] Sync respeita ocultas/edições minhas (D12)
- [ ] Rotina de recuperação (manual): quando o banco volta, sincroniza desde o último sync bem-sucedido
- [ ] Cron diário de segurança (resync dos últimos N dias)
- [ ] Erros logados de forma estruturada (visíveis nos logs da Vercel)

### Fase 3 — Categorização

- [ ] Seed das minhas categorias (fixos, ganhos, variáveis)
- [ ] Regras simples (D13): prioridade, first-match, 1 condição (equals/contains/regex) → categoria
- [ ] Categorização manual por transação (override)
- [ ] Flags: `from_reserve`, `ignored`, ocultar (D12)

### Fase 4 — Dashboard

- [ ] Mensal: ganhos vs gastos (sem reserva), saldo e acumulado (tabela + gráfico)
- [ ] Quebra por categoria no mês
- [ ] Lista de transações com filtros, edição de categoria/flags, ocultar/reexibir
- [ ] Aviso visual quando o banco estiver fora / dados desatualizados

## Backlog (pós-MVP)

- **Alertas/monitoria**: `GET /api/health` + monitor externo (UptimeRobot/Healthchecks.io) + alerta Telegram/Discord;
  recuperação automática quando o banco volta. Ver ARCHITECTURE.md.
- **Regras avançadas**: múltiplas condições (AND), `between` em valor, ações de flag (`from_reserve`/`ignored`),
  reaplicação retroativa com preview, inbox "criar regra a partir desta".
- **Reembolsos**: vínculo pagamento ↔ reembolso — desenhar quando houver um cenário real. Ver CATEGORIZATION.md.
- Orçamento por categoria, evolução de investimentos, projeções.

## Perguntas em aberto

| #   | Pergunta                                                                                                                 | Quando responder           |
| --- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| Q1  | Compra no cartão conta no mês da compra ou no mês da fatura?                                                             | Fase 1 (ver dados)         |
| Q2  | Como a Pluggy classifica/expõe a reserva (conta, investimento, transferência)? Dá para detectar resgate automaticamente? | Fase 1                     |
| Q3  | Reembolso: vínculo explícito, categoria "reembolso" ou ambos? (proposta em CATEGORIZATION.md)                            | Quando houver cenário real |
| Q4  | Como o app na Vercel conecta no Postgres pela infra existente (IP público vs. tunnel) — só validar                       | Antes do deploy            |
| Q5  | Quais campos da transação posso editar (descrição, data, valor?) além de categoria/flags                                 | Fase 1 (ver dados)         |
