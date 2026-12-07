import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  NuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from 'nuqs/adapters/testing';
import { TaskTable } from '../TaskTable';

const createTestWrapper = (
  initialParams = '',
  onUrlUpdate?: OnUrlUpdateFunction,
) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={initialParams} onUrlUpdate={onUrlUpdate} hasMemory>
        {children}
      </NuqsTestingAdapter>
    </QueryClientProvider>
  );
};

function latestSearchParams(onUrlUpdate: ReturnType<typeof vi.fn<OnUrlUpdateFunction>>) {
  const calls = onUrlUpdate.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1]![0]!.searchParams;
}

describe('TaskTable Component (Tracer Bullet)', () => {
  it('deve renderizar a tabela de tarefas filtradas por padrão com status code-review', async () => {
    const Wrapper = createTestWrapper();
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    // Deve exibir tarefas com status Code Review por padrão
    expect(screen.getByText('FIX: socket timeout em conexões de longa duração')).toBeInTheDocument();
    expect(screen.getByText('FIX: Erro de alinhamento no header mobile')).toBeInTheDocument();
    
    // Não deve exibir a tarefa de QA por padrão
    expect(screen.queryByText('FEAT: Adicionar filtro por data no Dashboard')).not.toBeInTheDocument();
  });

  it('deve filtrar as tarefas reativamente quando a URL contém parâmetros de busca', async () => {
    const Wrapper = createTestWrapper('?status=code-review&search=socket');
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText('FIX: socket timeout em conexões de longa duração')).toBeInTheDocument();
      expect(screen.queryByText('FIX: Erro de alinhamento no header mobile')).not.toBeInTheDocument();
    });
  });

  it('deve alternar as tarefas quando a URL é carregada com status QA', async () => {
    const Wrapper = createTestWrapper('?status=qa');
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText('FEAT: Adicionar filtro por data no Dashboard')).toBeInTheDocument();
      expect(screen.queryByText('FIX: socket timeout em conexões de longa duração')).not.toBeInTheDocument();
    });
  });

  it('deve exibir os badges de sneak peak de conflito e pipeline falha na listagem', async () => {
    const Wrapper = createTestWrapper('?status=all');
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    // task-3 possui conflitos de merge
    expect(screen.getByTestId('conflict-badge-task-3')).toBeInTheDocument();
    // task-2 possui falha na pipeline
    expect(screen.getByTestId('pipeline-failed-badge-task-2')).toBeInTheDocument();
  });

  it('deve ordenar as tarefas menores primeiro quando sortBySize está ativo', async () => {
    const Wrapper = createTestWrapper('?status=code-review&sortBySize=true&groupBy=false');
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    expect(screen.getByTestId('sort-by-size-btn')).toHaveTextContent(/Menores \(Ativo\)/i);
    expect(screen.getByTestId('files-changed-badge-task-1')).toHaveTextContent('1 mudança');
    expect(screen.getByTestId('change-size-badge-task-1')).toHaveTextContent('2 linhas');
    expect(screen.getByTestId('files-changed-badge-task-3')).toHaveTextContent('6 mudanças');
    expect(screen.getByTestId('change-size-badge-task-3')).toHaveTextContent('25 linhas');

    const rows = screen.getAllByTestId(/^task-row-/);
    expect(rows.map((row) => row.getAttribute('data-testid'))).toEqual([
      'task-row-task-1',
      'task-row-task-legacy-fe',
      'task-row-task-3',
    ]);
  });

  it('ao colar um link ClickUp, normaliza a busca, muda para Todos e abre a tarefa', async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    const Wrapper = createTestWrapper('?status=code-review', onUrlUpdate);
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    const input = screen.getByTestId('search-input');
    fireEvent.paste(input, {
      clipboardData: {
        getData: () => 'https://app.clickup.com/t/3034181/task-1',
      },
    });

    await waitFor(() => {
      expect(input).toHaveValue('task-1');
    });

    const params = latestSearchParams(onUrlUpdate);
    expect(params.get('search')).toBe('task-1');
    expect(params.get('status')).toBe('all');
    expect(params.get('taskId')).toBe('task-1');

    await waitFor(() => {
      expect(screen.getByTestId('task-row-task-1')).toHaveAttribute('data-selected', 'true');
      expect(screen.queryByTestId('task-row-task-3')).not.toBeInTheDocument();
    });
  });

  it('ao colar vários links ClickUp, filtra o conjunto e abre a primeira', async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    const Wrapper = createTestWrapper('?status=code-review', onUrlUpdate);
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    const input = screen.getByTestId('search-input');
    fireEvent.paste(input, {
      clipboardData: {
        getData: () =>
          [
            'https://app.clickup.com/t/3034181/task-3',
            'https://app.clickup.com/t/3034181/task-1',
          ].join('\n'),
      },
    });

    await waitFor(() => {
      expect(input).toHaveValue('task-3 task-1');
    });

    const params = latestSearchParams(onUrlUpdate);
    expect(params.get('search')).toBe('task-3 task-1');
    expect(params.get('status')).toBe('all');
    expect(params.get('taskId')).toBe('task-3');

    await waitFor(() => {
      expect(screen.getByTestId('task-row-task-3')).toBeInTheDocument();
      expect(screen.getByTestId('task-row-task-1')).toBeInTheDocument();
      expect(screen.queryByTestId('task-row-task-2')).not.toBeInTheDocument();
      expect(screen.getByTestId('task-row-task-3')).toHaveAttribute('data-selected', 'true');
    });
  });

  it('exibe mr_authors na linha da tarefa', async () => {
    const Wrapper = createTestWrapper('?status=code-review');
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-row-task-1')).toBeInTheDocument();
    });

    expect(screen.getByTestId('task-authors-task-1')).toHaveTextContent('Maria Dev, João FE');
  });

  it('mostra contadores por status nas abas ao colar vários links', async () => {
    const Wrapper = createTestWrapper('?status=all&search=task-3 task-1 task-2');
    render(<TaskTable />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: /Code Review \(2\)/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /QA \(1\)/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Todos \(3\)/ })).toBeInTheDocument();
  });
});
