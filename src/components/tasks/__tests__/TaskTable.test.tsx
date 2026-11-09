import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { TaskTable } from '../TaskTable';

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
    const Wrapper = createTestWrapper('?status=code-review&sortBySize=true');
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
});
