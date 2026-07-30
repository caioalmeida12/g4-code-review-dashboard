import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { TaskTable } from '../TaskTable';

describe('TaskTable Grouping Feature [G] (Slice 6)', () => {
  it('deve renderizar os cabeçalhos de seção ao ativar o agrupamento por categoria', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <NuqsTestingAdapter searchParams={{ groupBy: 'true' }}>
          <TaskTable />
        </NuqsTestingAdapter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('task-table')).toBeInTheDocument();
    });

    expect(screen.getByText(/Agrupar \(Ativo\)/i)).toBeInTheDocument();
    expect(screen.getByText(/⏳ CR PENDENTE/i)).toBeInTheDocument();
  });
});
