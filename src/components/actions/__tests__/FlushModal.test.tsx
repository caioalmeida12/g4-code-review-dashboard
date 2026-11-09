import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlushModal } from '../FlushModal';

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
});
