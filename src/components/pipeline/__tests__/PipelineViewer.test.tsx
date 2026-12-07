import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { PipelineViewer } from '../PipelineViewer';
import { server } from '../../../api/mocks/server';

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
    expect(screen.getByTestId('pipeline-global-status')).toHaveTextContent('Passou');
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

    expect(screen.getByTestId('pipeline-global-status')).toHaveTextContent('Falhou');
    expect(screen.getByText('Atenção:')).toBeInTheDocument();
    expect(screen.getByTestId('stage-card-test')).toBeInTheDocument();
    expect(screen.getByTestId('job-item-12')).toHaveTextContent('unit-tests');
  });

  it('deve permitir acionar o retorno para correção detectando o repo/API sem travar em front-end', async () => {
    const Wrapper = createTestWrapper();
    render(
      <PipelineViewer mrIid={102} taskId="task-2" projectPath="desenvolvimento/flex-api-ts" />,
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-viewer')).toBeInTheDocument();
    });

    const returnBtn = screen.getByTestId('pipeline-return-to-correction-btn');
    expect(returnBtn).toHaveTextContent('Retornar para Correção ("Corrigir pipeline (flex-api-ts)")');

    fireEvent.click(returnBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Tarefa enviada para Correção no ClickUp com mensagem "Corrigir pipeline \(flex-api-ts\)"/i)
      ).toBeInTheDocument();
    });
  });

  it('marca pnpm-audit e clickup-on-pipeline-fail como aviso e não devolve a tarefa', async () => {
    server.use(
      http.get('*/api/gitlab/mrs/:mrIid/pipeline', () =>
        HttpResponse.json({
          id: 77,
          status: 'failed',
          web_url: 'https://gitlab.example/p/77',
          ref: 'fix/aviso',
          sha: 'abc12345',
          jobs: [
            { id: 1, name: 'unit-tests', stage: 'test', status: 'success' },
            { id: 2, name: 'pnpm-audit', stage: 'audit', status: 'failed' },
            { id: 3, name: 'clickup-on-pipeline-fail', stage: 'notify', status: 'failed' },
          ],
        }),
      ),
    );
    const Wrapper = createTestWrapper();
    render(<PipelineViewer mrIid={101} taskId="task-1" />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-global-status')).toHaveTextContent('Aviso');
    });
    expect(screen.getByTestId('pipeline-warning-banner')).toHaveTextContent('pnpm-audit');
    expect(screen.getByTestId('pipeline-warning-banner')).toHaveTextContent('clickup-on-pipeline-fail');
    expect(screen.queryByTestId('pipeline-return-to-correction-btn')).not.toBeInTheDocument();
  });

  it('exibe alerta de falha de infra/CI com botão Reexecutar quando o trace indica erro de autenticação', async () => {
    server.use(
      http.get('*/api/gitlab/jobs/:jobId/trace', () =>
        HttpResponse.json({
          jobId: 12,
          isInfraError: true,
          category: 'auth',
          label: 'Autenticação / Token CI',
          summary: 'Falha de autenticação ou token expirado/sem permissão no runner. (job: install-deps)',
          snippet: "fatal: Authentication failed for 'https://git.g4flex.com.br:8081/desenvolvimento/flex-telemetry-tools.git/'",
        }),
      ),
    );

    const Wrapper = createTestWrapper();
    render(
      <PipelineViewer mrIid={102} taskId="task-2" projectPath="desenvolvimento/flex-case-front-end" />,
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(screen.getByTestId('pipeline-infra-banner')).toBeInTheDocument();
    });

    expect(screen.getByTestId('pipeline-infra-banner')).toHaveTextContent(/Autenticação \/ Token CI/i);
    expect(screen.getByTestId('pipeline-infra-snippet')).toHaveTextContent(/Authentication failed/i);
    expect(screen.getByTestId('pipeline-retry-infra-btn')).toBeInTheDocument();
    expect(screen.getByTestId('pipeline-return-to-correction-btn')).toHaveTextContent(/Retornar mesmo assim/i);
  });
});
