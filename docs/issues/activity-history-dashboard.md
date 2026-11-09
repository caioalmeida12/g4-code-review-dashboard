# Dashboard de ações do CR Web

## Problema

Quem usa o CR Web não tem visão agregada do que **já fez dentro do próprio app** (aprovar, devolver, flush, merge…). O histórico fica espalhado em ClickUp/GitLab.

## Persona

Revisor de code review (Caio). Quer, no CR Web:

1. **Dashboard** com estatísticas das próprias ações no app.
2. **Histórico** das tarefas que manipulou por aqui.

## Requisitos

### O que conta como ação

Eventos de alto nível disparados pelo CR Web (não log GCH / não agentes):

- `approve_mr`, `merge_mr`
- `devolver`, `return_pipeline`, `return_conflict`
- `flush_advance`, `flush_return`
- `pipeline_retry`
- (opcional de baixo nível só se não fizer parte de um fluxo composto)

### Dashboard

- Total de ações na janela; ações hoje.
- Breakdown por tipo de ação.
- Quantidade de **tarefas distintas** tocadas.
- Lista das tarefas manipuladas (última ação + contagem).
- **Calendário diário** estilo GitHub (~53 semanas), com intensidade por volume e clique no dia para filtrar o feed.

### Histórico

- Feed cronológico (mais recente primeiro).
- Filtros: janela (`days`), tipo de ação, busca (nome / id / detalhe).
- Cada entrada: ação, task, MR (se houver), detalhe, horário.

### Fonte de dados

- Persistência local JSONL (`.data/cr-actions.jsonl`), escrita pelo server do Vite.
- `POST /api/cr-actions` — registra ação (cliente após mutation bem-sucedida).
- `GET /api/cr-actions?days=&action=&q=` — lista + stats.

### Navegação

- Página `#/activity` (botão **Dashboard** / nav).

## Fora de escopo

- Log GCH / agentes.
- Sync com histórico nativo do ClickUp.
- Multi-usuário / auth.

## Critérios de aceite

1. Após aprovar/devolver/flush no CR, a ação aparece no histórico.
2. Dashboard agrega por tipo e por tarefa.
3. `lint`, `tsc -b` e testes do recorte passam.
