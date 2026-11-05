import React, { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TaskCommentsPanel } from '../TaskCommentsPanel';
import type { ProofToggleValue } from '../../../utils/proofAttestation';

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

function ToggleHarness() {
  const [value, setValue] = useState<ProofToggleValue>('unset');
  return (
    <TaskCommentsPanel
      taskId="task-1"
      taskUrl="https://app.clickup.com/t/task-1"
      proofValue={value}
      onProofValueChange={setValue}
    />
  );
}

describe('TaskCommentsPanel', () => {
  it('mostra comentários ClickUp abertos sem precisar expandir', async () => {
    wrap(
      <TaskCommentsPanel
        taskId="task-1"
        taskUrl="https://app.clickup.com/t/task-1"
      />,
    );

    expect(screen.getByTestId('task-comments-panel')).toBeInTheDocument();
    expect(screen.getByTestId('task-comments-open-clickup')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('task-comments-list')).toHaveTextContent(/prova/i);
    });

    await waitFor(() => {
      expect(screen.getByTestId('task-comment-image-mock-img-task-1')).toBeInTheDocument();
      expect(
        screen.getByTestId('task-comment-image-download-mock-img-task-1'),
      ).toHaveAttribute('href', expect.stringContaining('/api/clickup/media?'));
      expect(
        screen.getByTestId('task-comment-image-open-mock-img-task-1'),
      ).toHaveAttribute('target', '_blank');
    });
  });

  it('mostra legenda sob cada imagem da prova', async () => {
    wrap(
      <TaskCommentsPanel
        taskId="task-1"
        taskUrl="https://app.clickup.com/t/task-1"
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('task-comment-image-caption-mock-img-task-1'),
      ).toHaveTextContent(/Antes: checkbox marcado/i);
      expect(
        screen.getByTestId('task-comment-image-caption-mock-img-task-1-b'),
      ).toHaveTextContent(/Depois: checkbox permanece/i);
    });
  });

  it('abre imagem em lightbox interno ao clicar (sem sair do CR Web)', async () => {
    const user = userEvent.setup();
    wrap(
      <TaskCommentsPanel
        taskId="task-1"
        taskUrl="https://app.clickup.com/t/task-1"
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('task-comment-image-btn-mock-img-task-1'),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('task-comment-image-btn-mock-img-task-1'));

    expect(screen.getByTestId('proof-image-lightbox')).toBeInTheDocument();
    expect(screen.getByTestId('proof-image-lightbox-img')).toHaveAttribute(
      'src',
      expect.stringContaining('/api/clickup/media?'),
    );

    await user.click(screen.getByTestId('proof-image-lightbox-close'));
    expect(screen.queryByTestId('proof-image-lightbox')).not.toBeInTheDocument();
  });

  it('navega entre imagens no lightbox com setas', async () => {
    const user = userEvent.setup();
    wrap(
      <TaskCommentsPanel
        taskId="task-1"
        taskUrl="https://app.clickup.com/t/task-1"
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('task-comment-image-btn-mock-img-task-1'),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId('task-comment-image-btn-mock-img-task-1-b'),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('task-comment-image-btn-mock-img-task-1'));
    expect(screen.getByTestId('proof-image-lightbox-counter')).toHaveTextContent('1 / 2');

    await user.click(screen.getByTestId('proof-image-lightbox-next'));
    expect(screen.getByTestId('proof-image-lightbox-counter')).toHaveTextContent('2 / 2');
    expect(screen.getByTestId('proof-image-lightbox-img')).toHaveAttribute(
      'src',
      expect.stringContaining('prova-2'),
    );

    await user.click(screen.getByTestId('proof-image-lightbox-prev'));
    expect(screen.getByTestId('proof-image-lightbox-counter')).toHaveTextContent('1 / 2');
  });

  it('expõe toggle único vi / não encontrei na própria seção', async () => {
    const user = userEvent.setup();
    wrap(<ToggleHarness />);

    expect(screen.getByTestId('proof-toggle')).toBeInTheDocument();
    await user.click(screen.getByTestId('proof-toggle-seen'));
    expect(screen.getByTestId('proof-toggle-seen')).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByTestId('proof-toggle-not-found'));
    expect(screen.getByTestId('proof-toggle-not-found')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('proof-toggle-seen')).toHaveAttribute('aria-pressed', 'false');
  });

  it('colapsa comentários após marcar vista e permite reabrir', async () => {
    const user = userEvent.setup();
    wrap(<ToggleHarness />);

    await waitFor(() => {
      expect(screen.getByTestId('task-comments-list')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('proof-toggle-seen'));

    expect(screen.getByTestId('task-comments-panel')).toHaveAttribute(
      'data-collapsed',
      'true',
    );
    expect(screen.queryByTestId('task-comments-list')).not.toBeInTheDocument();
    expect(screen.getByTestId('proof-comments-expand')).toBeInTheDocument();
    expect(screen.getByTestId('proof-toggle-seen')).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByTestId('proof-comments-expand'));
    expect(screen.getByTestId('task-comments-list')).toBeInTheDocument();
    expect(screen.getByTestId('proof-comments-collapse')).toBeInTheDocument();
  });

  it('colapsa comentários após marcar não encontrei', async () => {
    const user = userEvent.setup();
    wrap(<ToggleHarness />);

    await waitFor(() => {
      expect(screen.getByTestId('task-comments-list')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('proof-toggle-not-found'));

    expect(screen.getByTestId('task-comments-panel')).toHaveAttribute(
      'data-collapsed',
      'true',
    );
    expect(screen.queryByTestId('task-comments-list')).not.toBeInTheDocument();
    expect(screen.getByTestId('proof-comments-expand')).toHaveTextContent(
      /não encontrada/i,
    );
  });
});
