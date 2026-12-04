# Personas — CR Web

## Revisor de code review

Quem usa o CR Web no dia a dia para decidir se uma task em Code Review avança (QA / merge) ou volta para correção. Fala em **prova de comportamento**, **base do MR**, **devolver**, **aprovar**, **flush** — não em nomes de componentes.

### Fluxo: Checklist de CR + intenção

Fluxo principal no detalhe da tarefa (modelos antigo e novo na mesma casca):

1. **Base do MR** — sistema
2. **Prova de comportamento** — humano; **uma vez por task** (persiste ao trocar de MR). Comentários do ClickUp aparecem **inline** com um toggle nativo **Vi a prova / Não encontrei** (sem checkboxes separados); o CR não detecta prova automaticamente.
3. **Diff revisado** — humano; **por MR** (zera ao trocar de MR). Marcar todos os arquivos do diff como vistos **marca o checkbox automaticamente** (desmarcar um arquivo desmarca)
4. **Pipeline / discussões** — sistema (bloqueante no modelo novo; informa intenção no antigo)

Bloqueio absoluto (ex.: base errada) faz **short-circuit**: passos seguintes inacessíveis; CTA primário = devolução daquele motivo.

A **intenção** escolhe um CTA primário no fim; **Outras opções** fica em disclosure de baixa hierarquia. Confirmação é um **resumo curto**, não o painel de checkboxes legado.

**flex-platform:** o CR **mergeia** a MR (CTA Merge / flush), mesmo com tags FE/BE legadas, e **avança a task para Homolog QA** (`cr-ok` + status). **Repos separados:** só **aprovam** no GitLab; QA mergeia.

**Squash no merge:** padrão **com squash** quando a source é feature/bugfix. **Sem squash** se source (ou source+target) for branch protected (`main`, `develop`, `pre-release`, `release`, `lts`, `legacy`) — ex.: `pre-release`→`develop`.

**Flush** não redesenha o checklist: consome atestados de sessão (prova + diff em todas as MRs) e mantém devoluções automáticas de gates absolutos. Antes de iniciar, o **pré-voo** lista cada task em Code Review com status do checklist (ok / falta prova / falta diff / sem MR).
