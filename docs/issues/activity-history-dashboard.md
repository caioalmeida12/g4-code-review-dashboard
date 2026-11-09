# Atividade — Histórico + Dashboard (CR Web)

## Problema

O que Caio (e os agentes) está fazendo já é registrado no GCH (`logs/YYYY-MM-DD.jsonl` via `log_activity`), mas isso só aparece via MCP. O CR Web é o cockpit diário e não mostra esse histórico.

## Persona

Caio — Tech Lead Front-End. Quer, no mesmo app do CR:

1. **Dashboard** do dia / janela recente (volume, tags, status, refs abertas).
2. **Histórico** cronológico filtrável de tudo que entrou no activity log.

## Requisitos

### Dashboard

- Cards: total na janela; por status (`started` / `completed` / `interrupted` / `blocked`).
- Contagem de **task_refs abertas** (última entrada da ref ainda é `started`).
- Breakdown por `tag` e por `agent`.
- Janela padrão: **7 dias** (ajustável).

### Histórico

- Feed cronológico (mais recente primeiro).
- Filtros: `days`, `tag`, `status`, `agent`, busca textual (`description` / `summary` / `task_ref`).
- Detalhe expansível: `summary` + lista de `files`.

### Fonte de dados

- Somente leitura dos JSONL do GCH.
- Diretório: `GCH_LOGS_DIR` ou fallbacks locais (`/mnt/c/Users/caiod/.global-context/logs`, `/home/caio/.global-context/logs`).
- API: `GET /api/activity?days=&tag=&status=&agent=&q=` → `{ entries, stats, meta }`.

### Navegação

- Troca entre **Code Review** e **Atividade** no header (hash `#/review` / `#/activity`).

## Fora de escopo

- Escrever/editar entradas pelo UI.
- Mesclar histórico ClickUp/GitLab nesta entrega.
- Autenticação (app local).

## Critérios de aceite

1. Com logs reais no disco, `/api/activity` devolve entradas e stats coerentes.
2. Página Atividade mostra dashboard + feed filtrável.
3. Navegação não quebra o dashboard de CR existente.
4. `lint`, `tsc -b` e testes do recorte passam.
