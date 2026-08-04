import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { MRList } from '../MRList';
import * as useMRsModule from '../../../hooks/entities/useMRs';
import type { GitLabMR } from '../../../types/mr';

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

describe('MRList Component', () => {
  it('deve renderizar a lista de MRs com identificadores de projeto e tipo de MR (Front-End vs Back-End)', async () => {
    const mockMRs: GitLabMR[] = [
      {
        id: 101,
        iid: 101,
        project_path: 'desenvolvimento/flex-case-front-end',
        title: 'Fix: ajuste no layout da tabela',
        description: '',
        state: 'opened',
        web_url: 'https://gitlab.com/desenvolvimento/flex-case-front-end/-/merge_requests/101',
        source_branch: 'fix/layout',
        target_branch: 'main',
        author: { name: 'Dev Front', username: 'dev.front' },
      },
      {
        id: 202,
        iid: 202,
        project_path: 'desenvolvimento/crm-service',
        title: 'Feat: novos endpoints de sincronização',
        description: '',
        state: 'opened',
        web_url: 'https://gitlab.com/desenvolvimento/crm-service/-/merge_requests/202',
        source_branch: 'feat/sync-api',
        target_branch: 'main',
        author: { name: 'Dev Back', username: 'dev.back' },
      },
    ];

    vi.spyOn(useMRsModule, 'useTaskMRs').mockReturnValue({
      mrs: mockMRs,
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });

    const Wrapper = createTestWrapper('?taskId=task-1');
    render(<MRList taskId="task-1" />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('mr-list')).toBeInTheDocument();
    });

    // Verificação de badges do primeiro MR (Front-End)
    expect(screen.getByTestId('mr-project-badge-101')).toHaveTextContent('Projeto: flex-case-front-end');
    expect(screen.getByTestId('mr-type-badge-101')).toHaveTextContent('Front-End');

    // Verificação de badges do segundo MR (Back-End / Não Front-End)
    expect(screen.getByTestId('mr-project-badge-202')).toHaveTextContent('Projeto: crm-service');
    expect(screen.getByTestId('mr-type-badge-202')).toHaveTextContent('Back-End');

    // Item de Back-End possui estilização de fundo/borda em tom roxo/púrpura
    const backEndCard = screen.getByTestId('mr-item-202');
    expect(backEndCard.className).toContain('border-purple-800');
  });

  it('deve exibir badge e botão de retorno para correção quando o MR tiver conflito de merge', async () => {
    const mockConflictMR: GitLabMR[] = [
      {
        id: 303,
        iid: 303,
        project_path: 'desenvolvimento/flex-case-front-end',
        title: 'Feat: funcionalidade com conflito',
        description: '',
        state: 'opened',
        web_url: 'https://gitlab.com/desenvolvimento/flex-case-front-end/-/merge_requests/303',
        source_branch: 'feat/conflito',
        target_branch: 'main',
        has_conflicts: true,
        merge_status: 'cannot_be_merged',
        author: { name: 'Dev Front', username: 'dev.front' },
      },
    ];

    vi.spyOn(useMRsModule, 'useTaskMRs').mockReturnValue({
      mrs: mockConflictMR,
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });

    const Wrapper = createTestWrapper('?taskId=task-conflict');
    render(<MRList taskId="task-conflict" />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('mr-list')).toBeInTheDocument();
    });

    expect(screen.getByTestId('mr-conflict-badge-303')).toHaveTextContent('Conflito de Merge');
    expect(screen.getByTestId('mr-return-conflict-btn-303')).toHaveTextContent('Retornar (Conflito)');
  });
});
