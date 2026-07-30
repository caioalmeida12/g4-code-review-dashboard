import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PipelineViewer } from '../PipelineViewer';

const createTestWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('PipelineViewer Component', () => {
  it('deve exibir indicador de carregamento inicialmente', () => {
    const Wrapper = createTestWrapper();
    render(<PipelineViewer mrIid={101} />, { wrapper: Wrapper });

    expect(screen.getByTestId('pipeline-loading')).toBeInTheDocument();
    expect(screen.getByText('Carregando informações da Pipeline do MR #101...')).toBeInTheDocument();
  });

  it('deve carregar e renderizar os detalhes da pipeline com estágios e jobs com sucesso', async () => {
    const Wrapper = createTestWrapper();
    render(<PipelineViewer mrIid={101} />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-viewer')).toBeInTheDocument();
    });

    // Header global
    expect(screen.getByTestId('pipeline-global-status')).toHaveTextContent('Passou (Success)');
    expect(screen.getByText('#9901')).toBeInTheDocument();
    expect(screen.getByText('fix/JUL000-corrigir-socket-timeout-master')).toBeInTheDocument();

    // Estágios renderizados
    expect(screen.getByTestId('stage-card-prepare')).toBeInTheDocument();
    expect(screen.getByTestId('stage-card-lint')).toBeInTheDocument();
    expect(screen.getByTestId('stage-card-test')).toBeInTheDocument();
    expect(screen.getByTestId('stage-card-build')).toBeInTheDocument();
    expect(screen.getByTestId('stage-card-deploy')).toBeInTheDocument();

    // Jobs renderizados dentro dos cartões de estágio
    expect(screen.getByTestId('job-item-1')).toHaveTextContent('setup-deps');
    expect(screen.getByTestId('job-item-2')).toHaveTextContent('eslint-check');
    expect(screen.getByTestId('job-item-3')).toHaveTextContent('unit-tests');
    expect(screen.getByTestId('job-item-4')).toHaveTextContent('build-app');
    expect(screen.getByTestId('job-item-5')).toHaveTextContent('deploy-staging');
  });

  it('deve exibir banner de alerta quando a pipeline tiver falha em algum job', async () => {
    const Wrapper = createTestWrapper();
    render(<PipelineViewer mrIid={102} />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-viewer')).toBeInTheDocument();
    });

    expect(screen.getByTestId('pipeline-global-status')).toHaveTextContent('Falhou (Failed)');
    expect(screen.getByText('Atenção:')).toBeInTheDocument();
    expect(screen.getByTestId('stage-card-test')).toBeInTheDocument();
    expect(screen.getByTestId('job-item-12')).toHaveTextContent('unit-tests');
  });

  it('deve permitir acionar o retorno para correção quando a pipeline falhar', async () => {
    const Wrapper = createTestWrapper();
    render(<PipelineViewer mrIid={102} taskId="task-2" />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-viewer')).toBeInTheDocument();
    });

    const returnBtn = screen.getByTestId('pipeline-return-to-correction-btn');
    expect(returnBtn).toBeInTheDocument();

    fireEvent.click(returnBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Tarefa enviada para Correção no ClickUp com mensagem "Corrigir pipeline front-end"/i)
      ).toBeInTheDocument();
    });
  });
});
