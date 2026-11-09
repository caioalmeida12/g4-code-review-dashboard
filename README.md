# CR Web — Code Review & Task Dashboard

Uma aplicação moderna e de alta performance construída com **React 19**, **TypeScript**, **Vite** e **TanStack Query** para automação de revisões de código (Code Review), integração entre Merge Requests do GitLab e tarefas do ClickUp.

---

## 🚀 Funcionalidades

- **Dashboard Unificado de Code Review**: Visualização centralizada de tarefas pendentes e seus respetivos Merge Requests.
- **Dashboard de ações**: histórico e estatísticas do que você fez no próprio CR Web (aprovar, devolver, flush, merge…) em `#/activity`.
- **Visualizador de Diffs Avançado**: Inspeção de alterações em tempo real com comentários em linha, status de arquivos vistos e atalhos rápidos.
- **Automação de Flush & Status**: Aprovação de MRs e atualização síncrona de status no ClickUp.
- **Filtros e Persistência**: Suporte a filtragem por tarefas front-end/back-end, busca textual e sincronização por URL.

---

## 🛠️ Tecnologias Utilizadas

- **Core**: React 19, TypeScript, Vite
- **Estilização**: Tailwind CSS v4, Lucide React
- **Gerenciamento de Estado**: TanStack React Query v5
- **Linting & Testes**: Oxlint, Vitest, React Testing Library, MSW

---

## 📦 Instalação e Configuração

### 1. Clonar o repositório

```bash
git clone https://github.com/seu-usuario/cr-web.git
cd cr-web
```

### 2. Instalar dependências

```bash
npm install
```

### 3. Configurar variáveis de ambiente

Copie o arquivo `.env.example` para `.env` e preencha suas credenciais:

```bash
cp .env.example .env
```

Campos configuráveis no `.env`:

| Variável | Descrição |
| --- | --- |
| `GITLAB_TOKEN` | Token de Acesso Pessoal (PAT) do GitLab |
| `GITLAB_BASE_URL` | URL base do servidor GitLab (ex: `https://gitlab.com`) |
| `CLICKUP_API_TOKEN` | Token da API do ClickUp |
| `CLICKUP_LIST_ID` | ID da lista padrão de tarefas no ClickUp |
| `VITE_GITLAB_BASE_URL` | URL pública do GitLab para links da interface |
| `VITE_API_BASE_URL` | (Opcional) URL base da API se hospedada externamente |
| `CR_ACTIONS_STORE` | (Opcional) Caminho do JSONL de ações do CR (`/.data/cr-actions.jsonl` por padrão) |

---

## 🧪 Executando o Projeto

### Servidor de Desenvolvimento

```bash
npm run dev
```

### Executar Testes Unitários

```bash
npx vitest run
```

### Validar Linting

```bash
npm run lint
```

### Build de Produção

```bash
npm run build
```

---

## 📄 Licença

Este projeto é disponibilizado sob a licença MIT.
