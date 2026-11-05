import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MRDiffViewer } from '../MRDiffViewer';
import { clearMockViewedFilesStore } from '../../../api/mocks/handlers';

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

describe('MRDiffViewer Component (Slice 3)', () => {
  beforeEach(() => {
    clearMockViewedFilesStore();
  });

  it('deve renderizar a árvore de arquivos e as linhas de diff do MR 101', async () => {
    const Wrapper = createTestWrapper();
    render(<MRDiffViewer mrIid={101} />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    expect(screen.getByText('src/services/socket.js')).toBeInTheDocument();
    expect(screen.getByText('+ socket.setTimeout(60000);')).toBeInTheDocument();
    expect(screen.getByText('+ setupSocketHeartbeat(socket);')).toBeInTheDocument();
  });

  it('deve permitir abrir o formulário inline, validar campo vazio com Yup e submeter comentário', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();
    render(<MRDiffViewer mrIid={101} />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    // Abrir formulário na linha 2
    const addCommentBtn = screen.getByTestId('add-comment-btn-2');
    await user.click(addCommentBtn);

    expect(screen.getByTestId('inline-comment-form')).toBeInTheDocument();

    // Tentar submeter sem texto para acionar validação Yup
    await user.click(screen.getByTestId('submit-comment-button'));

    await waitFor(() => {
      expect(screen.getByTestId('comment-error')).toBeInTheDocument();
      expect(screen.getByText('O comentário deve ter no mínimo 3 caracteres')).toBeInTheDocument();
    });

    // Digitar comentário válido
    const noteInput = screen.getByTestId('comment-note-input');
    fireEvent.change(noteInput, { target: { value: 'Excelente ajuste no timeout do socket!' } });

    // Submeter formulário via botão
    await user.click(screen.getByTestId('submit-comment-button'));

    await waitFor(() => {
      expect(screen.getByTestId('submitted-comment-2')).toBeInTheDocument();
      expect(screen.getByText('Excelente ajuste no timeout do socket!')).toBeInTheDocument();
    });
  });

  it('deve exibir a árvore vertical com estatísticas de linhas (+/-), badge de status (MODIFICADO) e permitir filtragem', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();
    render(<MRDiffViewer mrIid={101} />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    // Verificar pastas da árvore vertical
    expect(screen.getByText('src')).toBeInTheDocument();
    expect(screen.getByText('services')).toBeInTheDocument();
    expect(screen.getByText('socket.js')).toBeInTheDocument();

    // Verificar badge de status do arquivo
    expect(screen.getAllByText(/modificado/i).length).toBeGreaterThan(0);

    // Verificar estatísticas de linhas (+4 -1)
    expect(screen.getAllByText('+4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('-1').length).toBeGreaterThan(0);

    // Testar filtro de busca por arquivo
    const filterInput = screen.getByPlaceholderText('Filtrar arquivos...');
    await user.type(filterInput, 'socket');

    expect(screen.getByText('socket.js')).toBeInTheDocument();

    // Filtrar algo inexistente
    await user.clear(filterInput);
    await user.type(filterInput, 'inexistente.ts');

    expect(screen.queryByText('socket.js')).not.toBeInTheDocument();
  });

  it('deve permitir marcar um arquivo como visto e atualizar os contadores de progresso', async () => {
    const user = userEvent.setup();
    const Wrapper = createTestWrapper();

    render(<MRDiffViewer mrIid={101} />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    // Verificar contador inicial (Vistos: 0/1)
    expect(screen.getByText(/Vistos:\s*0\/1/)).toBeInTheDocument();

    // Clicar no botão 'Marcar como visto' no banner do arquivo ativo
    const toggleBtn = screen.getByTestId('toggle-current-file-viewed-btn');
    await user.click(toggleBtn);

    // Verificar que o botão mudou para 'Visto' e o contador atualizou
    await waitFor(() => {
      expect(screen.getByText(/Vistos:\s*1\/1/)).toBeInTheDocument();
      expect(screen.getByText('100% concluído')).toBeInTheDocument();
    });
  });

  it('deve chamar onAllFilesViewed e onDiffFullyViewedChange(true) ao marcar o último arquivo como visto', async () => {
    const user = userEvent.setup();
    const onAllFilesViewed = vi.fn();
    const onDiffFullyViewedChange = vi.fn();
    const Wrapper = createTestWrapper();

    render(
      <MRDiffViewer
        mrIid={101}
        onAllFilesViewed={onAllFilesViewed}
        onDiffFullyViewedChange={onDiffFullyViewedChange}
      />,
      {
        wrapper: Wrapper,
      },
    );

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('toggle-current-file-viewed-btn'));

    await waitFor(() => {
      expect(onDiffFullyViewedChange).toHaveBeenCalledWith(true);
      expect(onAllFilesViewed).toHaveBeenCalledTimes(1);
    });
  });

  it('deve chamar onDiffFullyViewedChange(false) ao desmarcar um arquivo já visto', async () => {
    const user = userEvent.setup();
    const onDiffFullyViewedChange = vi.fn();
    const Wrapper = createTestWrapper();

    render(
      <MRDiffViewer mrIid={101} onDiffFullyViewedChange={onDiffFullyViewedChange} />,
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('toggle-current-file-viewed-btn'));
    await waitFor(() => {
      expect(onDiffFullyViewedChange).toHaveBeenCalledWith(true);
    });

    onDiffFullyViewedChange.mockClear();
    await user.click(screen.getByTestId('toggle-current-file-viewed-btn'));

    await waitFor(() => {
      expect(onDiffFullyViewedChange).toHaveBeenCalledWith(false);
    });
  });

  it('deve exibir banner de alerta e botão de devolução por conflito quando hasConflict for true', async () => {
    const Wrapper = createTestWrapper();
    render(
      <MRDiffViewer
        mrIid={101}
        hasConflict={true}
        taskId="task-conflict"
        targetBranch="main"
        mrTitle="MR com conflito"
      />,
      { wrapper: Wrapper }
    );

    await waitFor(() => {
      expect(screen.getByTestId('mr-diff-viewer')).toBeInTheDocument();
    });

    expect(screen.getByTestId('diff-conflict-banner')).toBeInTheDocument();
    expect(screen.getByTestId('diff-conflict-banner')).toHaveTextContent(
      'Atenção: Este Merge Request possui conflitos de merge com a branch de destino (main)!'
    );
    expect(screen.getByTestId('diff-return-conflict-btn')).toHaveTextContent(
      'Retornar para Correção (Conflito)'
    );
  });
});


