# Modelo de dados — PROPOSTA v2 (para validação)

> Baseada nos dados reais do MeuPluggy (levantamento de 09/12/2026 com `npm run pluggy:inspect`,
> que imprime só estrutura e contagens). **Status: aguardando validação** — ver
> [Decisões para validar](#decisões-para-validar).

## 1. O que os dados reais mostraram

**Volume:** 1 item (MeuPluggy), 2 contas (conta corrente + cartão Nubank), ~13 meses de histórico
(out/2025 → dez/2026): 653 transações na conta corrente, 890 no cartão, 14 faturas, 353 investimentos.

| Achado                                                                                                                                                                                                                                                                   | Impacto no modelo                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sinal invertido entre contas.** Conta corrente: DEBIT negativo / CREDIT positivo. Cartão: compra (DEBIT) **positiva**, estorno/pagamento (CREDIT) **negativo**.                                                                                                        | Guardar `amount` como veio + coluna normalizada **`flow`** (negativo = dinheiro saiu de mim).                                                                        |
| **Datas em UTC** (`2026-11-30T03:00:00Z` = 30/11 00:00 em Brasília).                                                                                                                                                                                                     | Guardar `occurred_at` (timestamptz) **e** `local_date` (date em America/Sao_Paulo). Agregação mensal usa `local_date`.                                               |
| **Reserva = RDB/CDB Nubank.** Na conta corrente: "Aplicação RDB" (128, DEBIT) e "Resgate RDB" (88, CREDIT), `operationType = RESGATE_APLIC_FINANCEIRA`, categoria Pluggy `Investments`. Os 347 CDBs têm o **mesmo nome** — não dá para distinguir "caixinhas" pelo nome. | Aplicação/resgate são **movimentação interna** (não é gasto nem ganho). Ver decisão D-B.                                                                             |
| **Pagamento de fatura**: conta corrente `OUTROS/DEBIT` com "fatura" na descrição (14); cartão `PAGAMENTO_FATURA/CREDIT` (15).                                                                                                                                            | Regra padrão → categoria `Pagamento de fatura` (kind `transfer`). Confirma D5.                                                                                       |
| **Cartão: `date` cai no mês da fatura** em 97% (864/890); parcelas vêm como **uma transação por parcela** (`installmentNumber/totalInstallments`), cada uma no seu mês; `billId` em 94% (pendentes não têm).                                                             | Mês = `local_date` funciona para cartão; guardar `bill_id` e dados de parcela. Ver D-A.                                                                              |
| **Estornos no cartão** (`ESTORNO/CREDIT`, 18) e PIX recebidos de terceiros.                                                                                                                                                                                              | Classificação por **tipo da categoria**, não pelo sinal: um estorno categorizado em "Compras" **reduz** o gasto de Compras. Isso também resolve o reembolso simples. |
| **`merchant` sempre null** no MeuPluggy. **CPF/CNPJ da contraparte** presente em 85% (pagador) / 71% (recebedor) dos PIX; nome quase sempre null.                                                                                                                        | Regras por `description` e **`counterpart_document`**; sem tabela de merchants.                                                                                      |
| **Pendentes** no cartão (49, `status = PENDING`, sem `billId`).                                                                                                                                                                                                          | Ao virar POSTED a Pluggy pode trocar o id → resync por janela marca sumidas como `deleted_at`.                                                                       |
| **Moeda estrangeira**: 11 transações em USD no cartão, com `amountInAccountCurrency`.                                                                                                                                                                                    | `flow` sempre em BRL (usa `amountInAccountCurrency` quando a moeda ≠ BRL); guardar moeda/valor originais.                                                            |
| Categorias Pluggy: 130, hierárquicas (`parentId`). Na conta corrente: Transfers 262, Investments 216, Services 40…                                                                                                                                                       | Cache em `pluggy_categories`; fallback de categorização.                                                                                                             |
| Investimentos: 353 posições (347 CDB Nubank, 254 já resgatadas; 5 ações/ETF/FII). Movimentações: BUY/SELL/INTEREST, com IR/IOF.                                                                                                                                          | MVP guarda só **posições** (saldo). Movimentações ficam para depois (D-C).                                                                                           |

## 2. Tabelas

Convenções: ids da Pluggy são `text` (PK); dinheiro em `numeric(14,2)`; tempos em `timestamptz`;
toda tabela vinda da Pluggy tem `raw jsonb` (payload completo) + `synced_at`.

### Dados da Pluggy (o sync escreve; eu não edito)

```
items
  id text PK · connector_id int · connector_name text · status text · execution_status text
  last_updated_at timestamptz (Pluggy) · consent_expires_at timestamptz
  last_successful_sync_at timestamptz (nosso) · raw jsonb · created_at · updated_at

accounts
  id text PK · item_id → items · type text (BANK|CREDIT) · subtype text
  name text · number text · currency_code text · balance numeric(14,2)
  credit_limit numeric(14,2)? · available_credit_limit numeric(14,2)? · balance_due_date date?
  raw jsonb · synced_at

credit_card_bills
  id text PK · account_id → accounts · due_date date · closing_date date
  total_amount numeric(14,2) · minimum_payment numeric(14,2) · currency_code text
  raw jsonb · synced_at

investments                       -- só posições (D-C)
  id text PK · item_id → items · type text · subtype text · name text · issuer text?
  status text (ACTIVE|TOTAL_WITHDRAWAL) · balance numeric(14,2) · amount numeric(14,2)
  purchase_date date? · due_date date? · rate numeric? · rate_type text?
  raw jsonb · synced_at

pluggy_categories
  id text PK · description text · description_pt text · parent_id text?
```

### Transações (dados da Pluggy + meus campos)

```
transactions
  -- vindos da Pluggy (o sync atualiza)
  id text PK · account_id → accounts
  occurred_at timestamptz        -- date da Pluggy
  local_date date                -- occurred_at em America/Sao_Paulo (base dos meses)
  description text · description_raw text
  amount numeric(14,2)           -- como veio (sinal depende do tipo de conta!)
  currency_code text · amount_in_account_currency numeric(14,2)?
  flow numeric(14,2)             -- normalizado em BRL: < 0 saiu, > 0 entrou (ver §3)
  type text (DEBIT|CREDIT) · status text (POSTED|PENDING)
  operation_type text?           -- PIX, CARTAO, BOLETO, RESGATE_APLIC_FINANCEIRA, PAGAMENTO_FATURA…
  payment_method text?           -- PIX, BOLETO, TEF, OTHER
  pluggy_category_id text? → pluggy_categories
  counterpart_document text?     -- CPF/CNPJ do outro lado (payer em CREDIT, receiver em DEBIT)
  counterpart_document_type text?
  counterpart_name text?
  bill_id text? → credit_card_bills
  installment_number int? · total_installments int? · purchase_date date?
  raw jsonb · synced_at · deleted_at timestamptz?   -- sumiu da Pluggy (ex.: pendente que virou outra)

  -- meus (o sync NUNCA toca)
  category_id int? → categories
  category_source text (rule|manual|pluggy|none)
  rule_id int? → category_rules
  from_reserve bool default false
  hidden_at timestamptz?         -- "apaguei" (D12)
  note text?
  user_description text?         -- Q5: só descrição editável no MVP (proposta)

  índices: (account_id, local_date), (local_date), (category_id), (counterpart_document)
```

> `ignored` some: passa a ser **a categoria de kind `transfer`** (pagamento de fatura, aplicação/resgate
> RDB, transferência entre minhas contas). Uma coisa só para manter.

### Meus dados

```
categories
  id serial PK · name text unique · kind text (fixed_expense|variable_expense|fixed_income|transfer)
  color text? · sort int · archived_at?

category_rules                    -- MVP: 1 condição (D13)
  id serial PK · priority int · enabled bool
  field text   (description|counterpart_document|counterpart_name|operation_type|pluggy_category|account_type|type)
  operator text (equals|contains|regex)
  value text · case_insensitive bool default true
  category_id → categories · set_from_reserve bool?
  created_at · updated_at

manual_entries                    -- ex.: rendimento CDB (D6)
  id serial PK · local_date date · description text · flow numeric(14,2)
  category_id → categories · from_reserve bool default false · note text?
```

### Operação

```
sync_runs
  id serial PK · item_id · mode (backfill|incremental|recover|webhook)
  window_from date? · window_to date? · started_at · finished_at? · status (running|ok|error)
  stats jsonb (inseridas/atualizadas/removidas por tipo) · error text?

webhook_events
  id serial PK · event text · item_id text? · payload jsonb · received_at · processed_at? · error text?
```

## 3. Regras de cálculo

**`flow` (normalização de sinal):**

| Conta  | `flow`                                                                           |
| ------ | -------------------------------------------------------------------------------- |
| BANK   | `amount` (já vem com sinal: saída negativa)                                      |
| CREDIT | `-amount` (compra positiva vira saída negativa; estorno/pagamento viram entrada) |

Moeda ≠ BRL: usa `amount_in_account_currency` (com a mesma regra de sinal).

**Agregação mensal** (por `local_date`, ignorando `hidden_at`/`deleted_at` e categorias `transfer`):

- **Gastos** = `-Σ flow` das categorias `fixed_expense` + `variable_expense`, **com `from_reserve = false`**
  → estornos e reembolsos categorizados no mesmo grupo **abatem** automaticamente.
- **Ganhos** = `Σ flow` das categorias `fixed_income`.
- **Saldo** = ganhos − gastos · **Acumulado** = soma corrida do saldo.
- `manual_entries` entram nas mesmas contas.
- Transações **sem categoria** aparecem num balde "Sem categoria" (não somem do total) até eu classificar.

## 4. Regras do sync

- Upsert por `id`; atualiza só colunas "vindas da Pluggy"; **nunca** sobrescreve as minhas.
- Transação existente com `hidden_at` continua oculta.
- Resync por janela (ex.: últimos 30 dias): ids que estão no banco nessa janela e não vieram → `deleted_at`.
  Se reaparecerem, `deleted_at = null`.
- Categorização roda só em transações com `category_source` ≠ `manual` (regras → fallback Pluggy).
- Backfill inicial: todo o histórico disponível (hoje ~13 meses) de contas, transações (v2), faturas,
  investimentos e categorias.

## 5. Categorias e regras iniciais (seed)

Kinds: **Fixos** (Casa, Saúde, Assinaturas, Carro…), **Ganhos** (Salário, PPR, 13º, Rendimento CDB…),
**Variáveis** (Outros), **Transferências** (`transfer`).

Regras padrão sugeridas pelos dados:

| Prioridade | Condição                                                  | Categoria                                      |
| ---------- | --------------------------------------------------------- | ---------------------------------------------- |
| 10         | `operation_type = PAGAMENTO_FATURA`                       | Pagamento de fatura (`transfer`)               |
| 11         | `account_type = BANK` e `description` contém "fatura" (*) | Pagamento de fatura (`transfer`)               |
| 20         | `operation_type = RESGATE_APLIC_FINANCEIRA`               | Reserva (aplicação/resgate) (`transfer`)       |
| 30         | `pluggy_category = Same person transfer`                  | Transferência entre minhas contas (`transfer`) |

(*) Regra de 2 condições: no MVP vira `description regex ^Pagamento de fatura` (a confirmar com o texto real).

## Decisões para validar

| #       | Pergunta                                        | Proposta                                                                                                                                                                                                                                                                                 |
| ------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D-A** | Cartão: mês da compra ou da fatura?             | Usar **`local_date`** (já coincide com o mês da fatura em 97%; parcelas caem cada uma no seu mês). Guardar `bill_id` para uma visão "por fatura" depois.                                                                                                                                 |
| **D-B** | Reserva: como contar "gasto pago pela reserva"? | Aplicação/resgate RDB = **transferência** (fora da conta). O gasto em si é marcado `from_reserve` (manual ou por regra). Alternativa: tratar o **resgate líquido do mês** como abatimento — mais automático, porém o Nubank resgata sozinho quando o saldo não cobre, o que distorceria. |
| **D-C** | Investimentos no MVP?                           | Só **posições** (saldo atual por investimento). Movimentações (BUY/SELL/INTEREST, IR/IOF) ficam para depois.                                                                                                                                                                             |
| **D-D** | `ignored` vira categoria `transfer`?            | Sim (um conceito só).                                                                                                                                                                                                                                                                    |
| **D-E** | Q5 — campos editáveis?                          | MVP: categoria, `from_reserve`, ocultar, nota e descrição. Valor/data **não** editáveis (se precisar, ocultar e criar `manual_entry`).                                                                                                                                                   |
| **D-F** | Transação sem categoria                         | Balde "Sem categoria" visível no mês (não excluir do total).                                                                                                                                                                                                                             |
