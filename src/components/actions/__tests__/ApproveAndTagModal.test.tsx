import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse, delay } from 'msw';
import { server } from '../../../api/mocks/server';
import { ApproveAndTagModal } from '../ApproveAndTagModal';

import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

const createTestWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <NuqsTestingAdapter>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </NuqsTestingAdapter>
  );
};

async function attestProof(user: ReturnType<typeof userEvent.setup>) {
  const toggle = await screen.findByTestId('proof-toggle-seen');
  await user.click(toggle);
}

describe('ApproveAndTagModal Component (Slice 5)', () => {
  it('deve renderizar o modal com as opções de aprovação de MR e tag ClickUp', () => {
    const Wrapper = createTestWrapper();
    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="86851abc1"
        taskCustomId="FLEX-101"
        mrIid={101}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    expect(screen.getByTestId('approve-modal')).toBeInTheDocument();
    expect(screen.getByText(/Aprovar e Mover Tarefa FLEX-101/i)).toBeInTheDocument();
    expect(screen.getByTestId('proof-attestation-block')).toBeInTheDocument();
    expect(screen.getByTestId('proof-toggle-seen')).toBeInTheDocument();
    expect(screen.getByTestId('proof-toggle-not-found')).toBeInTheDocument();
    expect(screen.getByLabelText(/Aprovar MR #101 no GitLab/i)).toBeChecked();
    expect(screen.getByLabelText(/Adicionar Tag no ClickUp/i)).toBeChecked();
    expect(screen.getByTestId('tag-select')).toHaveValue('cr-front-end-ok');
  });

  it('bloqueia aprovação e mostra banner quando flex-platform mira master', async () => {
    server.use(
      http.get('*/api/gitlab/tasks/task-legacy-fe/mrs', () =>
        HttpResponse.json([
          {
            id: 101,
            iid: 101,
            title: 'MR master',
            description: '',
            state: 'opened',
            project_path: 'desenvolvimento/flex-platform',
            web_url:
              'https://git.g4flex.com.br:8081/desenvolvimento/flex-platform/-/merge_requests/101',
            source_branch: 'feat/x',
            target_branch: 'master',
            author: { name: 'Dev', username: 'dev' },
            pipeline: { id: 1, status: 'success', web_url: '' },
          },
        ]),
      ),
    );

    const Wrapper = createTestWrapper();
    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="task-legacy-fe"
        taskCustomId="LEG001"
        mrIid={101}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(screen.getByTestId('base-mismatch-banner')).toBeInTheDocument();
    });
    expect(screen.getByTestId('confirm-approve-btn')).toBeDisabled();
    expect(screen.getByTestId('confirm-approve-btn')).toHaveAttribute(
      'title',
      expect.stringMatching(/Base do MR incorreta/i),
    );
  });

  it('não bloqueia repo separado mirando master (mapa só no flex-platform)', async () => {
    server.use(
      http.get('*/api/gitlab/tasks/task-legacy-fe/mrs', () =>
        HttpResponse.json([
          {
            id: 467,
            iid: 467,
            title: 'MR legado main',
            description: '',
            state: 'opened',
            project_path: 'desenvolvimento/crm-service',
            web_url:
              'https://git.g4flex.com.br:8081/desenvolvimento/crm-service/-/merge_requests/467',
            source_branch: 'feat/sla',
            target_branch: 'main',
            author: { name: 'Dev', username: 'dev' },
            pipeline: { id: 1, status: 'success', web_url: '' },
          },
        ]),
      ),
    );

    const Wrapper = createTestWrapper();
    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="task-legacy-fe"
        taskCustomId="LEG001"
        mrIid={467}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(screen.getByTestId('confirm-approve-btn')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('base-mismatch-banner')).not.toBeInTheDocument();
  });

  it('devolve pedindo prova com comentário pronto no ClickUp', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();
    const handleSuccess = vi.fn();
    let commentText = '';
    server.use(
      http.post('*/api/clickup/tasks/:taskId/tags/:tag', () =>
        HttpResponse.json({ success: true }),
      ),
      http.put('*/api/clickup/tasks/:taskId/status', () =>
        HttpResponse.json({ success: true }),
      ),
      http.post('*/api/clickup/tasks/:taskId/comments', async ({ request }) => {
        const body = (await request.json()) as { commentText?: string };
        commentText = body.commentText || '';
        return HttpResponse.json({ success: true });
      }),
    );

    const Wrapper = createTestWrapper();
    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="task-legacy-fe"
        taskCustomId="17tmpu81zgh"
        mrIid={101}
        onClose={handleClose}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper },
    );

    await user.click(screen.getByTestId('proof-toggle-not-found'));
    await user.click(screen.getByTestId('proof-not-found-return-btn'));

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
      expect(commentText).toMatch(/prova de comportamento/i);
    });
  });

  it('deve submeter a aprovação do MR, adição de tag e mudança de status com sucesso', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();
    const handleClose = vi.fn();
    const handleSuccess = vi.fn();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="86851abc1"
        taskCustomId="FLEX-101"
        mrIid={101}
        onClose={handleClose}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper }
    );

    await attestProof(user);
    const submitBtn = screen.getByTestId('confirm-approve-btn');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('deve exigir confirmação explícita ao tentar mover tarefa para homologação com a pipeline em andamento ou com falha', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();
    const handleClose = vi.fn();
    const handleSuccess = vi.fn();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="task-2"
        taskCustomId="JUL002"
        mrIid={102}
        onClose={handleClose}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper }
    );

    // Aguarda carregar dados do MR
    await waitFor(() => {
      expect(screen.getByTestId('pipeline-warning-banner')).toBeInTheDocument();
    });

    const submitBtn = screen.getByTestId('confirm-approve-btn');
    expect(submitBtn).toBeDisabled();

    await attestProof(user);
    expect(submitBtn).toBeDisabled();

    const confirmCheckbox = screen.getByTestId('confirm-pipeline-checkbox');
    await user.click(confirmCheckbox);
    expect(confirmCheckbox).toBeChecked();

    const enabledSubmit = screen.getByTestId('confirm-approve-btn');
    expect(enabledSubmit).not.toBeDisabled();
    await user.click(enabledSubmit);

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('deve bloquear o botão de submit enquanto os dados dos MRs estão carregando (proteção contra race condition)', async () => {
    // Simula delay de rede no carregamento dos MRs para task-2
    server.use(
      http.get('*/api/gitlab/tasks/task-2/mrs', async () => {
        await delay(500);
        return HttpResponse.json([
          {
            id: 102,
            iid: 102,
            project_id: 42,
            title: 'Feat: date range filter',
            description: '',
            state: 'opened',
            web_url: 'https://gitlab.g4.com/front/flex-case/-/merge_requests/102',
            source_branch: 'feat/date-range-filter',
            target_branch: 'develop',
            author: { name: 'Ana', username: 'ana.silva' },
            pipeline: { id: 9902, status: 'failed', web_url: 'https://gitlab.g4.com/-/pipelines/9902' },
          },
        ]);
      })
    );

    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="task-2"
        taskCustomId="JUL002"
        mrIid={102}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    // Enquanto carrega, o botão de submit deve estar desabilitado
    const submitBtn = screen.getByTestId('confirm-approve-btn');
    expect(submitBtn).toBeDisabled();

    // Deve mostrar mensagem de loading
    expect(screen.getByText(/Carregando dados dos Merge Requests/i)).toBeInTheDocument();

    // Depois que o loading termina, o pipeline warning deve aparecer (pipeline failed)
    await waitFor(() => {
      expect(screen.getByTestId('pipeline-warning-banner')).toBeInTheDocument();
    });

    // Botão continua desabilitado (agora por causa do pipeline failed, não do loading)
    expect(submitBtn).toBeDisabled();
  });

  it('deve exibir warning e bloquear submit quando MR existe mas não possui dados de pipeline', async () => {
    // Mock retorna MR sem campo pipeline
    server.use(
      http.get('*/api/gitlab/tasks/task-no-pipeline/mrs', () => {
        return HttpResponse.json([
          {
            id: 200,
            iid: 200,
            project_id: 42,
            title: 'MR sem pipeline',
            description: '',
            state: 'opened',
            web_url: 'https://gitlab.g4.com/-/merge_requests/200',
            source_branch: 'feat/no-pipeline',
            target_branch: 'develop',
            author: { name: 'Dev', username: 'dev' },
            // pipeline ausente propositalmente
          },
        ]);
      })
    );

    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="task-no-pipeline"
        taskCustomId="TEST-NP"
        mrIid={200}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    // Após carregar os MRs, deve exibir o warning de pipeline indisponível
    await waitFor(() => {
      expect(screen.getByTestId('pipeline-warning-banner')).toBeInTheDocument();
    });

    expect(screen.getByText(/Não foi possível obter o status da pipeline/i)).toBeInTheDocument();

    const submitBtn = screen.getByTestId('confirm-approve-btn');
    expect(submitBtn).toBeDisabled();
  });

  it('deve renderizar simultaneamente o aviso de tarefa mista e o banner de falha na pipeline', async () => {
    // Mock de tarefa mista (com tag back-end) e MR com pipeline falhada
    server.use(
      http.get('*/api/clickup/tasks', () => {
        return HttpResponse.json([
          {
            id: 'mixed-failed-task',
            custom_id: 'MIX-001',
            name: 'FEAT: Integração Fullstack',
            description: 'MR: https://gitlab.g4.com/front/flex-case/-/merge_requests/301',
            status: { status: 'code review', color: '#ffaa00', type: 'custom' },
            tags: [
              { name: 'front-end', tag_fg: '#ffffff', tag_bg: '#1890ff' },
              { name: 'back-end', tag_fg: '#ffffff', tag_bg: '#722ed1' },
            ],
            url: 'https://app.clickup.com/t/mixed-failed-task',
            mr_urls: ['https://gitlab.g4.com/front/flex-case/-/merge_requests/301'],
          },
        ]);
      }),
      http.get('*/api/gitlab/tasks/mixed-failed-task/mrs', () => {
        return HttpResponse.json([
          {
            id: 301,
            iid: 301,
            project_id: 42,
            title: 'Feat: fullstack feature',
            description: '',
            state: 'opened',
            web_url: 'https://gitlab.g4.com/-/merge_requests/301',
            source_branch: 'feat/fullstack',
            target_branch: 'develop',
            author: { name: 'Dev', username: 'dev' },
            pipeline: { id: 9903, status: 'failed', web_url: 'https://gitlab.g4.com/-/pipelines/9903' },
          },
        ]);
      })
    );

    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="mixed-failed-task"
        taskCustomId="MIX-001"
        mrIid={301}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    // Deve carregar dados e exibir AMBOS os avisos (pipeline failed e tarefa mista)
    await waitFor(() => {
      expect(screen.getByTestId('pipeline-warning-banner')).toBeInTheDocument();
      expect(screen.getByTestId('mixed-task-warning')).toBeInTheDocument();
    });

    expect(screen.getByText(/Atenção: A pipeline deste MR falhou!/i)).toBeInTheDocument();
    expect(screen.getByText(/Tarefa Mista \(Front-end & Back-end\)/i)).toBeInTheDocument();
  });

  it('deve exibir o banner de aviso de conflito de merge e o botão de devolução direta por conflito', async () => {
    server.use(
      http.get('*/api/clickup/tasks', () => {
        return HttpResponse.json([
          {
            id: 'conflict-task',
            custom_id: 'CONF-001',
            name: 'Fix: ajuste com conflito',
            description: 'MR: https://gitlab.g4.com/front/flex-case/-/merge_requests/401',
            status: { status: 'code review', color: '#ffaa00', type: 'custom' },
            tags: [{ name: 'front-end', tag_fg: '#ffffff', tag_bg: '#1890ff' }],
            url: 'https://app.clickup.com/t/conflict-task',
            mr_urls: ['https://gitlab.g4.com/front/flex-case/-/merge_requests/401'],
          },
        ]);
      }),
      http.get('*/api/gitlab/tasks/conflict-task/mrs', () => {
        return HttpResponse.json([
          {
            id: 401,
            iid: 401,
            project_id: 42,
            title: 'Fix: ajuste com conflito',
            description: '',
            state: 'opened',
            web_url: 'https://gitlab.g4.com/-/merge_requests/401',
            source_branch: 'fix/conflito',
            target_branch: 'develop',
            has_conflicts: true,
            merge_status: 'cannot_be_merged',
            author: { name: 'Dev', username: 'dev' },
          },
        ]);
      })
    );

    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="conflict-task"
        taskCustomId="CONF-001"
        mrIid={401}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    await waitFor(() => {
      expect(screen.getByTestId('conflict-warning-banner')).toBeInTheDocument();
    });

    expect(screen.getByText(/possui conflitos de merge com a branch de destino/i)).toBeInTheDocument();
    expect(screen.getByTestId('quick-return-conflict-btn')).toBeInTheDocument();
  });

  it('deve permitir incluir um comentário no ClickUp no ato de aprovar ou retornar uma tarefa', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();
    const handleSuccess = vi.fn();
    let commentReceived: string | null = null;

    server.use(
      http.post('*/api/clickup/tasks/:taskId/comments', async ({ request }) => {
        const body: any = await request.json();
        commentReceived = body.commentText;
        return HttpResponse.json({ success: true });
      })
    );

    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        mode="reject"
        taskId="86851abc1"
        taskCustomId="FLEX-101"
        onClose={handleClose}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper }
    );

    expect(screen.getByTestId('add-comment-checkbox')).toBeChecked();
    expect(screen.getByTestId('modal-comment-textarea')).toBeInTheDocument();

    const textarea = screen.getByTestId('modal-comment-textarea');
    await user.type(textarea, 'Necessário ajustar testes unitários antes do merge');

    await user.click(screen.getByTestId('confirm-reject-btn'));

    await waitFor(() => {
      expect(commentReceived).toBe('Necessário ajustar testes unitários antes do merge');
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('deve retornar individualmente para cada MR comentando no ClickUp quando a tarefa tiver mais de 1 MR com conflito', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();
    const handleSuccess = vi.fn();
    const commentsReceived: string[] = [];

    server.use(
      http.get('*/api/gitlab/tasks/multi-conflict-task/mrs', () => {
        return HttpResponse.json([
          {
            id: 501,
            iid: 501,
            project_id: 42,
            title: 'Fix: primeiro MR com conflito',
            description: '',
            state: 'opened',
            web_url: 'https://gitlab.g4.com/-/merge_requests/501',
            source_branch: 'fix/conflito-1',
            target_branch: 'develop',
            has_conflicts: true,
            merge_status: 'cannot_be_merged',
            author: { name: 'Dev', username: 'dev' },
          },
          {
            id: 502,
            iid: 502,
            project_id: 42,
            title: 'Fix: segundo MR com conflito',
            description: '',
            state: 'opened',
            web_url: 'https://gitlab.g4.com/-/merge_requests/502',
            source_branch: 'fix/conflito-2',
            target_branch: 'develop',
            has_conflicts: true,
            merge_status: 'cannot_be_merged',
            author: { name: 'Dev', username: 'dev' },
          },
        ]);
      }),
      http.post('*/api/clickup/tasks/:taskId/comments', async ({ request }) => {
        const body: any = await request.json();
        commentsReceived.push(body.commentText);
        return HttpResponse.json({ success: true });
      })
    );

    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="multi-conflict-task"
        taskCustomId="MULTI-001"
        onClose={handleClose}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper }
    );

    await waitFor(() => {
      expect(screen.getByTestId('conflict-warning-banner')).toBeInTheDocument();
    });

    expect(screen.getByText(/Atenção: A tarefa possui 2 Merge Requests com conflito de merge!/i)).toBeInTheDocument();

    const quickReturnBtn = screen.getByTestId('quick-return-conflict-btn');
    await user.click(quickReturnBtn);

    await waitFor(() => {
      expect(commentsReceived).toHaveLength(2);
      expect(commentsReceived[0]).toContain('MR !501');
      expect(commentsReceived[1]).toContain('MR !502');
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('deve permitir aprovar sem avançar (desmarcando GitLab MR e mantendo status em Code Review)', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();
    const handleSuccess = vi.fn();
    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="86851abc1"
        taskCustomId="FLEX-101"
        mrIid={101}
        onClose={handleClose}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper }
    );

    const checkbox = screen.getByTestId('without-advancing-checkbox');
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);

    expect(checkbox).toBeChecked();
    expect(screen.getByLabelText(/Aprovar MR #101 no GitLab/i)).toBeDisabled();
    expect(screen.getByTestId('status-select')).toHaveValue('code review');

    await attestProof(user);
    const submitBtn = screen.getByTestId('confirm-approve-btn');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('hidrata prova atestada a partir do ClickUp e não posta comentário de auditoria duplicado', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();
    const handleSuccess = vi.fn();
    let proofAuditPosts = 0;

    server.use(
      http.get('*/api/clickup/tasks/86851abc1/comments', () =>
        HttpResponse.json([
          {
            id: 'c-proof',
            text: 'Print do fluxo antes/depois.',
            date: '1700000000000',
            user: 'dev',
          },
          {
            id: 'c-attest',
            text: 'CR — Prova de comportamento atestada.',
            date: '1700000100000',
            user: 'revisor',
          },
        ]),
      ),
      http.post('*/api/clickup/tasks/:taskId/comments', async ({ request }) => {
        const body = (await request.json()) as { commentText?: string };
        if (body.commentText?.match(/prova de comportamento atestada/i)) {
          proofAuditPosts += 1;
        }
        return HttpResponse.json({ success: true });
      }),
    );

    const Wrapper = createTestWrapper();
    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="86851abc1"
        taskCustomId="FLEX-101"
        mrIid={101}
        initialWithoutAdvancing={true}
        onClose={handleClose}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(screen.getByTestId('proof-toggle-seen')).toHaveAttribute('aria-pressed', 'true');
    });
    expect(screen.getByTestId('confirm-approve-btn')).not.toBeDisabled();

    await user.click(screen.getByTestId('confirm-approve-btn'));

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
    });
    expect(proofAuditPosts).toBe(0);
  });

  it('deve inicializar no modo sem avançar quando a prop initialWithoutAdvancing for verdadeira', () => {
    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="86851abc1"
        taskCustomId="FLEX-101"
        mrIid={101}
        initialWithoutAdvancing={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    expect(screen.getByTestId('without-advancing-checkbox')).toBeChecked();
    expect(screen.getByLabelText(/Aprovar MR #101 no GitLab/i)).toBeDisabled();
    expect(screen.getByTestId('status-select')).toHaveValue('code review');
  });

  it('deve alternar para aprovação sem avançar via botão rápido na mensagem de warning da pipeline', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();

    render(
      <ApproveAndTagModal
        isOpen={true}
        taskId="task-2"
        taskCustomId="JUL002"
        mrIid={102}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-warning-banner')).toBeInTheDocument();
    });

    const quickApproveBtn = screen.getByTestId('quick-approve-without-advancing-btn');
    await user.click(quickApproveBtn);

    expect(screen.getByTestId('without-advancing-checkbox')).toBeChecked();
    expect(screen.getByTestId('status-select')).toHaveValue('code review');
    expect(screen.getByTestId('confirm-approve-btn')).toBeDisabled();
    await attestProof(user);
    expect(screen.getByTestId('confirm-approve-btn')).not.toBeDisabled();
  });
});
