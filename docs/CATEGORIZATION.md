# Categorização e agregações

## Categorias

Cada categoria tem um **tipo** (`kind`):

| kind               | Exemplos                                                 | Entra no mês? |
| ------------------ | -------------------------------------------------------- | ------------- |
| `fixed_expense`    | Casa, Saúde, Assinaturas, Carro                          | Sim (gasto)   |
| `fixed_income`     | Salário, PPR, 13º, Rendimento CDB                        | Sim (ganho)   |
| `variable_expense` | Outros (varia mês a mês)                                 | Sim (gasto)   |
| `transfer`         | Pagamento de fatura, transferência entre contas próprias | Não           |

"Fixo" = recorrente, mesmo com valor variável.

## Edições e transações ocultas (D12)

A Pluggy é a fonte dos dados brutos, mas eu posso mexer nas transações. O sync **nunca desfaz** o que eu fiz:

- **"Apagar" uma transação da Pluggy = ocultar** (`hidden_at` preenchido). Ela continua no banco para que o
  upsert do sync a reconheça pelo id e **não a recrie nem reexiba**. Fica fora de todos os cálculos.
  Dá para reexibir pela UI (filtro "mostrar ocultas").
- **Diferente de `deleted_at`**: esse é quando a _Pluggy_ removeu a transação (detectado no resync).
- **Edições**: o sync atualiza só os campos brutos vindos da Pluggy. Campos editados por mim ficam em colunas
  próprias (ex.: `user_description`) e têm prioridade na exibição; categoria/flags com override manual também
  não são tocados. Quais campos serão editáveis: Q5.
- Transações criadas manualmente por mim (ex.: rendimento CDB) ficam em `manual_entries`, nunca tocadas pelo sync.

## Motor de regras

> **MVP (D13):** só regras simples — 1 condição (campo + `equals`/`contains`/`regex`) → categoria, por prioridade,
> first-match. O formato completo abaixo (múltiplas condições, ações de flag, reaplicação com preview, inbox)
> está no **backlog**.

Ordem de resolução da categoria de uma transação:

1. **Override manual** (se eu categorizei na mão, nunca é sobrescrito)
2. **Minhas regras**, por prioridade, **primeira que casar vence**
3. **Categoria da Pluggy** (fallback, mapeada ou exibida como está)

### Formato de regra

```
rule
  priority        int        (menor = avaliada antes)
  conditions[]    (todas precisam casar — AND)
    field         description | merchant_name | merchant_cnpj | counterpart_document
                  | counterpart_name | pluggy_category | account | type (DEBIT/CREDIT) | amount
    operator      equals | contains | starts_with | regex | between (amount)
    value         string / número / padrão regex
    case_insensitive bool
  actions
    category_id
    from_reserve  bool?   (opcional)
    ignored       bool?   (opcional)
  enabled bool
```

Exemplos:

| Regra               | Condição                                                    | Ação                                                           |
| ------------------- | ----------------------------------------------------------- | -------------------------------------------------------------- |
| Merchant ABC é Casa | `merchant_name contains "ABC"`                              | categoria = Casa                                               |
| Netflix/Spotify     | `description regex /netflix\|spotify/i`                     | categoria = Assinaturas                                        |
| Salário             | `type = CREDIT` AND `counterpart_document = <CNPJ empresa>` | categoria = Salário                                            |
| Pagamento de fatura | `description regex /pagamento.*fatura/i`                    | categoria = Pagamento de fatura (`transfer`), `ignored = true` |

Campos como `merchant`, documento do pagador/recebedor (PIX via `paymentData`) **dependem do que a Pluggy
devolve** — confirmar na Fase 1 com dados reais.

### Comportamento

- Regra nova/alterada → **reaplicar retroativamente** em transações sem override manual (com preview de
  "quantas transações seriam afetadas").
- Guardar `category_source` (`manual` | `rule:<id>` | `pluggy`) para saber de onde veio cada categoria.
- Inbox: transações que caíram no fallback da Pluggy → revisar e, com um clique, "criar regra a partir desta"
  (pré-preenchendo merchant/descrição).
- Regex validada ao salvar (evitar regex inválida/catastrófica).

## Reserva

- Flag `from_reserve` na transação: o gasto foi coberto pela reserva → **não entra** nos gastos do mês.
- Pode ser definida manualmente ou por regra.
- Q2: se a reserva for uma conta/investimento identificável na Pluggy, dá para detectar o resgate e marcar
  automaticamente. Avaliar na Fase 1.

## Reembolsos (backlog — desenhar com um cenário real)

Cenário: eu pago R$ 300 de um jantar, um amigo me devolve R$ 150 via PIX.
Sem tratamento: gasto de 300 + ganho de 150 → infla os dois lados.

### Proposta

- Tabela de vínculo `transaction_links (expense_id, reimbursement_id, amount)`:
  - um gasto pode ter **vários** reembolsos (vários amigos), parciais;
  - um reembolso pode cobrir parte de mais de um gasto (raro, mas o modelo aceita).
- Na agregação:
  - **gasto líquido** = gasto − soma dos reembolsos vinculados (na categoria do gasto);
  - o crédito do reembolso **não** conta como ganho.
- Mês: o reembolso abate no **mês do gasto** (mesmo que chegue no mês seguinte) — a confirmar.
- UX: na transação de crédito, botão "isto é reembolso de…" → lista de gastos próximos (±N dias, valor ≤).
  Futuro: sugestão automática por valor (ex.: metade/terço do gasto) e pessoa recorrente.
- Atalho para casos simples: regra/categoria "Reembolso" sem vínculo, que simplesmente não entra como ganho
  (perde a dedução no gasto, mas resolve 80%).

Decidir na Fase 3 se o MVP tem só o atalho ou já o vínculo (Q3).

## Agregações

Considerando só transações não ignoradas, não ocultas (`hidden_at`) e não removidas (`deleted_at`):

- **Gastos do mês** = Σ despesas (`fixed_expense` + `variable_expense`) com `from_reserve = false`,
  líquidas de reembolsos vinculados
- **Ganhos do mês** = Σ receitas (`fixed_income`), excluindo créditos marcados como reembolso
- **Saldo do mês** = ganhos − gastos
- **Acumulado** = soma corrida do saldo: `SUM(saldo) OVER (ORDER BY mes)`
- Quebra por categoria dentro do mês

Implementação: view SQL `monthly_summary` (e `monthly_by_category`).
Q1 (mês da compra vs mês da fatura no cartão) define qual data usar para o cartão.
