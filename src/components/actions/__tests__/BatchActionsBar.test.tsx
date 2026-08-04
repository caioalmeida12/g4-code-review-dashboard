import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BatchActionsBar } from '../BatchActionsBar';

const createTestWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('BatchActionsBar Component (Slice 6)', () => {
  it('não deve renderizar a barra quando nenhuma tarefa estiver selecionada', () => {
    const Wrapper = createTestWrapper();
    render(
      <BatchActionsBar
        selectedTaskIds={[]}
        onClearSelection={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    expect(screen.queryByTestId('batch-actions-bar')).not.toBeInTheDocument();
  });

  it('deve renderizar a barra com a quantidade de itens selecionados e executar aprovação em lote', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();
    const handleClear = vi.fn();
    const handleSuccess = vi.fn();

    render(
      <BatchActionsBar
        selectedTaskIds={['86851abc1', '86851abc2']}
        onClearSelection={handleClear}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper }
    );

    expect(screen.getByTestId('batch-actions-bar')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText(/tarefas selecionadas/i)).toBeInTheDocument();

    const batchApproveBtn = screen.getByTestId('batch-approve-btn');
    await user.click(batchApproveBtn);

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClear).toHaveBeenCalled();
    });
  });

  it('deve executar a aprovação em lote sem avançar status ao clicar em Aprovar (Sem Avançar)', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();
    const handleClear = vi.fn();
    const handleSuccess = vi.fn();

    render(
      <BatchActionsBar
        selectedTaskIds={['86851abc1', '86851abc2']}
        onClearSelection={handleClear}
        onSuccess={handleSuccess}
      />,
      { wrapper: Wrapper }
    );

    const btn = screen.getByTestId('batch-approve-without-advancing-btn');
    expect(btn).toBeInTheDocument();
    await user.click(btn);

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClear).toHaveBeenCalled();
    });
  });
});
