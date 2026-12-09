# Modelo de dados — RASCUNHO

> ⚠️ **A validar em detalhe após a primeira integração com a Pluggy (Fase 1).**
> Nada aqui é definitivo; serve de ponto de partida.

```
items              id (pluggy), connector, status, last_successful_sync_at, created_at, updated_at
accounts           id (pluggy), item_id, type (BANK|CREDIT), subtype, name, number, balance, currency, raw jsonb
transactions       id (pluggy), account_id, date, description, amount numeric, type (DEBIT|CREDIT),
                   status, pluggy_category_id, merchant_name, merchant_cnpj, counterpart_document,
                   counterpart_name, raw jsonb,
                   user_description, (outros user_* conforme Q5),
                   category_id, category_source (manual|rule|pluggy), rule_id,
                   from_reserve bool, ignored bool,
                   hidden_at  (ocultada por mim — sync não recria/reexibe),
                   deleted_at (removida pela Pluggy), created_at, updated_at
credit_card_bills  id (pluggy), account_id, due_date, total_amount, raw jsonb
investments        id (pluggy), item_id, type, subtype, name, balance, raw jsonb
investment_txs     id (pluggy), investment_id, date, type, amount, raw jsonb
categories         id, name, kind (fixed_expense|fixed_income|variable_expense|transfer), color, icon
category_rules     id, priority, enabled, conditions jsonb, category_id, set_from_reserve, set_ignored
pluggy_categories  id, description, parent_id   (cache de /categories)
transaction_links  expense_id, reimbursement_id, amount   (reembolsos)
manual_entries     id, date, description, amount, category_id   (ex.: rendimento CDB, D6)
webhook_events     id, event, item_id, payload jsonb, received_at, processed_at, error
sync_runs          id, item_id, mode (backfill|incremental|recover), from, to, started_at, finished_at,
                   status, stats jsonb, error
```

Princípios:

- Upsert idempotente pelo id da Pluggy.
- Sempre guardar o payload bruto (`raw jsonb`) para reprocessar sem chamar a API.
- Valores monetários em `numeric(14,2)`, nunca float.
- Campos editados por mim (categoria, flags, `user_*`, `hidden_at`) **não** são sobrescritos pelo sync.
- Nunca dar `DELETE` em transação vinda da Pluggy: ocultar (`hidden_at`) ou marcar removida (`deleted_at`).
