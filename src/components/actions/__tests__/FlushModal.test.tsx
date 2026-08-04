import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlushModal } from '../FlushModal';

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

describe('FlushModal Component', () => {
  it('não deve renderizar quando isOpen for falso', () => {
    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={false} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    expect(screen.queryByTestId('flush-modal')).not.toBeInTheDocument();
  });

  it('deve renderizar o modal com informações e o botão de Iniciar Flush', () => {
    const Wrapper = createTestWrapper();
    render(<FlushModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />, {
      wrapper: Wrapper,
    });

    expect(screen.getByTestId('flush-modal')).toBeInTheDocument();
    expect(screen.getByText(/Processador de Flush/i)).toBeInTheDocument();
    expect(screen.getByTestId('start-flush-btn')).toBeInTheDocument();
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
});
