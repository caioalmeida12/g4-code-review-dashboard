import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { FlushModal } from '../FlushModal';
import { server } from '../../../api/mocks/server';
import { mockClickUpTasks } from '../../../api/mocks/mockTasks';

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

describe('FlushModal Component', () => {
  it('não deve renderizar quando isOpen for falso', () => {
    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={false} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    expect(screen.queryByTestId('flush-modal')).not.toBeInTheDocument();
  });

  it('deve renderizar o modal com pré-voo, checkbox de pipelines e o botão de Iniciar Flush', async () => {
    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    expect(screen.getByTestId('flush-modal')).toBeInTheDocument();
    expect(screen.getByText(/Processador de Flush/i)).toBeInTheDocument();
    expect(screen.getByTestId('flush-preflight')).toBeInTheDocument();
    expect(screen.getByTestId('run-pipelines-checkbox')).toBeInTheDocument();
    expect(screen.getByTestId('run-pipelines-checkbox')).toBeChecked();
    expect(screen.getByTestId('start-flush-btn')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('flush-preflight-list')).toBeInTheDocument();
      expect(screen.getByTestId('flush-preflight-ready-count')).toBeInTheDocument();
    });
  });

  it('deve permitir desmarcar o disparo de pipelines', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();

    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    const checkbox = screen.getByTestId('run-pipelines-checkbox');
    expect(checkbox).toBeChecked();

    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText(/Sem disparo de pipelines/i)).toBeInTheDocument();
  });

  it('deve executar o processo de Flush e exibir o relatório de execuções', async () => {
    const user = userEvent.setup();
    const handleSuccess = vi.fn();
    const Wrapper = createTestWrapper();

    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={handleSuccess} />, {
      wrapper: Wrapper,
    });

    const startBtn = screen.getByTestId('start-flush-btn');
    await user.click(startBtn);

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
    });

    expect(screen.getByText(/Histórico da Execução/i)).toBeInTheDocument();
  });

  it('com runPipelines ativo e checklist incompleto dispara pipelines falhadas (retried)', async () => {
    const user = userEvent.setup();
    const task = mockClickUpTasks.find((t) => t.id === 'task-legacy-fe');
    expect(task).toBeTruthy();

    const retrySpy = vi.fn();

    server.use(
      http.get('*/api/clickup/tasks', () => HttpResponse.json(task ? [task] : [])),
      http.get('*/api/gitlab/tasks/task-legacy-fe/mrs', () =>
        HttpResponse.json([
          {
            id: 101,
            iid: 101,
            project_path: 'front/flex-case',
            title: 'Fix: legado FE',
            state: 'opened',
            pipeline: { id: 1, status: 'failed', web_url: 'https://gitlab/p/1' },
          },
        ]),
      ),
      http.post('*/api/gitlab/mrs/:mrIid/pipeline/retry', ({ params }) => {
        retrySpy(params.mrIid);
        return HttpResponse.json({ success: true, mrIid: Number(params.mrIid) });
      }),
    );

    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(screen.getByTestId('flush-preflight-list')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('start-flush-btn'));

    await waitFor(() => {
      expect(retrySpy).toHaveBeenCalledWith('101');
      expect(screen.getByText(/Pipeline Disparada/i)).toBeInTheDocument();
      expect(screen.getByText(/Pipeline acionada\/reiniciada/i)).toBeInTheDocument();
    });
  });

  it('sem prova mas com conflito de merge devolve automaticamente', async () => {
    const user = userEvent.setup();
    const tagSpy = vi.fn();

    server.use(
      http.get('*/api/clickup/tasks', () =>
        HttpResponse.json([
          {
            id: 'task-conflict',
            custom_id: 'CFL001',
            name: 'FIX: conflito no merge',
            status: { status: 'code review', color: '#ffaa00', type: 'custom' },
            tags: [{ name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#000' }],
          },
        ]),
      ),
      http.get('*/api/gitlab/tasks/task-conflict/mrs', () =>
        HttpResponse.json([
          {
            id: 201,
            iid: 201,
            project_path: 'front/flex-case',
            title: 'MR com conflito',
            state: 'opened',
            has_conflicts: true,
            merge_status: 'cannot_be_merged',
            pipeline: { status: 'success', jobs: [] },
          },
        ]),
      ),
      http.post('*/api/clickup/tasks/:taskId/tags/:tag', ({ params }) => {
        tagSpy(params.tag);
        return HttpResponse.json({ success: true });
      }),
    );

    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(screen.getByTestId('flush-preflight-list')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('start-flush-btn'));

    await waitFor(() => {
      expect(tagSpy).toHaveBeenCalledWith('cr-front-end-corrigir');
      expect(screen.getByText(/Devolvida/i)).toBeInTheDocument();
      expect(screen.getByText(/Conflito de Merge/i)).toBeInTheDocument();
    });
  });

  it('sem prova mas com base errada devolve automaticamente', async () => {
    const user = userEvent.setup();
    const tagSpy = vi.fn();

    server.use(
      http.get('*/api/clickup/tasks', () =>
        HttpResponse.json([
          {
            id: 'task-wrong-base',
            custom_id: 'HM001',
            name: '[Homologação em Massa 26.9] checkbox callcenter',
            status: { status: 'code review', color: '#ffaa00', type: 'custom' },
            tags: [{ name: '[FE] REVISAR', tag_fg: '#fff', tag_bg: '#000' }],
          },
        ]),
      ),
      http.get('*/api/gitlab/tasks/task-wrong-base/mrs', () =>
        HttpResponse.json([
          {
            id: 301,
            iid: 301,
            project_path: 'g4/flex-platform',
            source_branch: 'fix/hm-develop',
            target_branch: 'develop',
            title: 'Fix homolog',
            state: 'opened',
            pipeline: { status: 'success', jobs: [] },
          },
        ]),
      ),
      http.post('*/api/clickup/tasks/:taskId/tags/:tag', ({ params }) => {
        tagSpy(params.tag);
        return HttpResponse.json({ success: true });
      }),
    );

    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(screen.getByTestId('flush-preflight-list')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('start-flush-btn'));

    await waitFor(() => {
      expect(tagSpy).toHaveBeenCalledWith('cr-corrigir');
      expect(screen.getByText(/base errada/i)).toBeInTheDocument();
    });
  });

  it('saudável sem prova atestada aguarda revisão humana sem avançar', async () => {
    const user = userEvent.setup();
    const approveSpy = vi.fn();

    const task = mockClickUpTasks.find((t) => t.id === 'task-legacy-fe');
    expect(task).toBeTruthy();

    server.use(
      http.get('*/api/clickup/tasks', () => HttpResponse.json(task ? [task] : [])),
      http.get('*/api/gitlab/tasks/task-legacy-fe/mrs', () =>
        HttpResponse.json([
          {
            id: 101,
            iid: 101,
            project_path: 'front/flex-case',
            title: 'Fix: legado FE',
            state: 'opened',
            pipeline: { status: 'success', jobs: [] },
          },
        ]),
      ),
      http.post('*/api/gitlab/mrs/:mrIid/approve', () => {
        approveSpy();
        return HttpResponse.json({ success: true });
      }),
    );

    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(screen.getByTestId('flush-preflight-list')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('start-flush-btn'));

    await waitFor(() => {
      expect(screen.getByText(/Aguardando revisão humana \(prova\/diff\)/i)).toBeInTheDocument();
    });
    expect(approveSpy).not.toHaveBeenCalled();
  });

  it('painel de inspeção exibe a task selecionada e comentários do ClickUp', async () => {
    const user = userEvent.setup();
    const task = mockClickUpTasks.find((t) => t.id === 'task-legacy-fe');
    expect(task).toBeTruthy();

    server.use(
      http.get('*/api/clickup/tasks', () => HttpResponse.json(task ? [task] : [])),
      http.get('*/api/gitlab/tasks/task-legacy-fe/mrs', () =>
        HttpResponse.json([
          {
            id: 101,
            iid: 101,
            project_path: 'front/flex-case',
            title: 'Fix: legado FE',
            state: 'opened',
            pipeline: { status: 'success', jobs: [] },
          },
        ]),
      ),
    );

    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(screen.getByTestId('flush-preflight-list')).toBeInTheDocument();
    });

    await waitFor(() => {
      const inspector = screen.getByTestId('flush-task-inspector');
      expect(within(inspector).getByText(task!.name)).toBeInTheDocument();
    });

    const inspector = screen.getByTestId('flush-task-inspector');
    await waitFor(() => {
      expect(
        within(inspector).getByText(/Prova: teste vermelho→verde e print do fluxo/i),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('flush-preflight-row-task-legacy-fe'));
    expect(
      within(screen.getByTestId('flush-task-inspector')).getByText(task!.name),
    ).toBeInTheDocument();
  });

  it('desmarcar task no pré-voo impede ação automática no Flush', async () => {
    const user = userEvent.setup();
    const tagSpy = vi.fn();

    server.use(
      http.get('*/api/clickup/tasks', () =>
        HttpResponse.json([
          {
            id: 'task-conflict-exclude',
            custom_id: 'CFL002',
            name: 'FIX: conflito para pular',
            status: { status: 'code review', color: '#ffaa00', type: 'custom' },
            tags: [{ name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#000' }],
            url: 'https://app.clickup.com/t/task-conflict-exclude',
          },
        ]),
      ),
      http.get('*/api/gitlab/tasks/task-conflict-exclude/mrs', () =>
        HttpResponse.json([
          {
            id: 401,
            iid: 401,
            project_path: 'front/flex-case',
            title: 'MR com conflito',
            state: 'opened',
            has_conflicts: true,
            merge_status: 'cannot_be_merged',
            pipeline: { status: 'success', jobs: [] },
          },
        ]),
      ),
      http.post('*/api/clickup/tasks/:taskId/tags/:tag', ({ params }) => {
        tagSpy(params.tag);
        return HttpResponse.json({ success: true });
      }),
    );

    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(screen.getByTestId('flush-toggle-task-task-conflict-exclude')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('flush-toggle-task-task-conflict-exclude'));
    await user.click(screen.getByTestId('start-flush-btn'));

    await waitFor(() => {
      expect(screen.getByText(/Pulada manualmente neste Flush/i)).toBeInTheDocument();
    });
    expect(tagSpy).not.toHaveBeenCalled();
  });
});
