import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { TaskDetailPanel } from '../TaskDetailPanel';
import { clearMockViewedFilesStore } from '../../../api/mocks/handlers';
import { clearDiffReviewSession } from '../../../utils/diffReviewSession';

const createTestWrapper = (initialParams = '') => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={initialParams}>
        {children}
      </NuqsTestingAdapter>
    </QueryClientProvider>
  );
};

describe('TaskDetailPanel Component (Slice 2)', () => {
  beforeEach(() => {
    clearMockViewedFilesStore();
    clearDiffReviewSession();
  });

  it('deve exibir mensagem de instrução quando nenhuma tarefa está selecionada na URL', () => {
    const Wrapper = createTestWrapper();
    render(<TaskDetailPanel />, { wrapper: Wrapper });

    expect(
      screen.getByText('Selecione uma tarefa na tabela para ver os detalhes e Merge Requests.')
    ).toBeInTheDocument();
  });

  it('deve carregar os detalhes da tarefa e a lista de MRs associados quando taskId está presente na URL', async () => {
    const Wrapper = createTestWrapper('?status=code-review&taskId=task-1');
    render(<TaskDetailPanel />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-detail-panel')).toBeInTheDocument();
    });

    // Detalhes da tarefa
    expect(screen.getByText('JUL001')).toBeInTheDocument();
    expect(screen.getByText('FIX: socket timeout em conexões de longa duração')).toBeInTheDocument();
    expect(screen.getAllByText('Caio Santos')[0]).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.getByTestId('mr-list')).toBeInTheDocument();
        expect(screen.getByText('Fix: resolver socket timeout em conexões keep-alive')).toBeInTheDocument();
        expect(screen.getAllByText('fix/JUL000-corrigir-socket-timeout-master')[0]).toBeInTheDocument();
        expect(screen.getAllByText('Pipeline OK')[0]).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
  });

  it('deve exibir o visualizador de MR (MRDiffViewer) na mesma página quando mrId está presente na URL', async () => {
    const Wrapper = createTestWrapper('?status=code-review&taskId=task-1&mrId=101');
    render(<TaskDetailPanel />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-detail-panel')).toBeInTheDocument();
      expect(screen.getByTestId('tab-diff')).toBeInTheDocument();
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    expect(screen.getByText('src/services/socket.js')).toBeInTheDocument();
  });

  it('modelo novo: checklist com CTA Merge (sem botões legados de aprovar)', async () => {
    const onDevolver = vi.fn();
    const onToggle = vi.fn();

    const Wrapper = createTestWrapper('?status=code-review&taskId=task-1&mrId=101');
    render(
      <TaskDetailPanel
        onOpenDevolverModal={onDevolver}
        isExpanded={false}
        onToggleExpand={onToggle}
      />,
      { wrapper: Wrapper }
    );

    await waitFor(() => {
      expect(screen.getByTestId('review-checklist')).toHaveAttribute(
        'data-layout',
        'dock',
      );
      expect(screen.getByTestId('checklist-dock-bar')).toBeInTheDocument();
      expect(screen.getByTestId('checklist-primary-cta')).toBeInTheDocument();
      expect(screen.queryByTestId('approve-and-move-btn')).not.toBeInTheDocument();
      expect(screen.getByTestId('toggle-expand-btn')).toBeInTheDocument();
    });

    expect(screen.getByTestId('checklist-primary-cta')).toBeDisabled();
    // MR do mock é flex-case, não flex-platform: modelo novo só aprova e o QA mergeia.
    expect(screen.getByTestId('checklist-primary-cta')).toHaveTextContent(/aprovar e mover/i);

    const { fireEvent } = await import('@testing-library/react');
    fireEvent.click(screen.getByTestId('checklist-dock-toggle'));

    await waitFor(() => {
      expect(screen.getByTestId('checklist-dock-panel')).toBeInTheDocument();
      expect(screen.getByTestId('task-comments-list')).toHaveTextContent(/prova/i);
    });

    fireEvent.click(screen.getByTestId('proof-toggle-seen'));
    fireEvent.click(screen.getByTestId('checklist-diff-reviewed'));

    await waitFor(() => {
      expect(screen.getByTestId('checklist-primary-cta')).not.toBeDisabled();
    });
  });

  it('modelo antigo: checklist com CTA Aprovar; Outras opções inclui sem avançar', async () => {
    const onApprove = vi.fn();
    const onCorrection = vi.fn();
    const onToggle = vi.fn();

    const Wrapper = createTestWrapper('?status=code-review&taskId=task-legacy-fe&mrId=101');
    render(
      <TaskDetailPanel
        onOpenApproveModal={onApprove}
        onOpenCorrectionModal={onCorrection}
        isExpanded={false}
        onToggleExpand={onToggle}
      />,
      { wrapper: Wrapper }
    );

    await waitFor(() => {
      expect(screen.getByTestId('review-checklist')).toHaveAttribute(
        'data-layout',
        'dock',
      );
      expect(screen.getByTestId('checklist-primary-cta')).toBeInTheDocument();
      expect(screen.queryByTestId('merge-mr-btn')).not.toBeInTheDocument();
    });

    const { fireEvent } = await import('@testing-library/react');
    fireEvent.click(screen.getByTestId('checklist-dock-toggle'));
    await waitFor(() => {
      expect(screen.getByTestId('checklist-other-options-toggle')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('checklist-other-options-toggle'));
    fireEvent.click(screen.getByTestId('checklist-other-approve_without_advancing'));
    expect(onApprove).toHaveBeenCalledWith(
      'task-legacy-fe',
      'LEG001',
      101,
      true,
      false,
    );
  });

  it('marca Diff revisado automaticamente ao marcar todos os arquivos do diff como vistos', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper('?status=code-review&taskId=task-1&mrId=101');
    render(<TaskDetailPanel />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    const { fireEvent } = await import('@testing-library/react');
    fireEvent.click(screen.getByTestId('checklist-dock-toggle'));

    await waitFor(() => {
      expect(screen.getByTestId('checklist-diff-reviewed')).not.toBeChecked();
    });

    await user.click(screen.getByTestId('toggle-current-file-viewed-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('checklist-diff-reviewed')).toBeChecked();
    });
  });

  it('deve alternar para a aba da Pipeline e renderizar o PipelineViewer ao clicar em tab-pipeline', async () => {
    const Wrapper = createTestWrapper('?status=code-review&taskId=task-1&mrId=101');
    render(<TaskDetailPanel />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('tab-pipeline')).toBeInTheDocument();
    });

    const { fireEvent } = await import('@testing-library/react');
    fireEvent.click(screen.getByTestId('tab-pipeline'));

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-viewer')).toBeInTheDocument();
      expect(screen.getByTestId('stage-card-prepare')).toBeInTheDocument();
    });
  });
});
