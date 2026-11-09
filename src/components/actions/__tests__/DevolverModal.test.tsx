import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DevolverModal } from '../DevolverModal';
import { server } from '../../../api/mocks/server';
import { http, HttpResponse } from 'msw';

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

describe('DevolverModal', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('devolve com motivo de base errada: tag cr-corrigir + status + comentário', async () => {
    const user = userEvent.setup();
    const calls: Array<{ url: string; body?: any }> = [];
    server.use(
      http.post('*/api/clickup/tasks/:taskId/tags/:tag', ({ params, request }) => {
        calls.push({ url: request.url });
        return HttpResponse.json({ success: true, tag: params.tag });
      }),
      http.put('*/api/clickup/tasks/:taskId/status', async ({ request }) => {
        const body = await request.json();
        calls.push({ url: request.url, body });
        return HttpResponse.json({ success: true });
      }),
      http.post('*/api/clickup/tasks/:taskId/comments', async ({ request }) => {
        const body = await request.json();
        calls.push({ url: request.url, body });
        return HttpResponse.json({ success: true });
      }),
    );

    const onSuccess = vi.fn();
    const onClose = vi.fn();
    wrap(
      <DevolverModal
        isOpen
        taskId="task-1"
        taskCustomId="JUL001"
        taskName="OUT000-[Homologação em Massa 26.9] Erro no checkbox"
        initialReasonId="homolog_wrong_base"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    expect(screen.getByTestId('devolver-reason-select')).toHaveValue('homolog_wrong_base');

    await waitFor(() => {
      expect(screen.getByTestId('devolver-base-context')).toBeInTheDocument();
      expect(screen.getByTestId('devolver-expected-target')).toHaveTextContent('pre-release');
      expect(screen.getByTestId('devolver-mr-101')).toHaveAttribute('data-base-ok', 'false');
      expect(screen.getByTestId('devolver-base-context')).toHaveTextContent(/MR !101/);
      expect(screen.getByTestId('devolver-base-context')).toHaveTextContent(/develop/);
      expect(screen.getByTestId('devolver-base-context')).toHaveTextContent(/deveria ser/);
    });

    await user.click(screen.getByTestId('confirm-devolver-btn'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });

    expect(calls.some((c) => c.url.includes('/tags/cr-corrigir'))).toBe(true);
    expect(calls.some((c) => c.body?.status === 'em correção')).toBe(true);
    const commentCall = calls.find(
      (c) => typeof c.body?.commentText === 'string' && c.body.commentText.includes('pre-release'),
    );
    expect(commentCall?.body?.commentText).toContain('Branches com base errada:');
    expect(commentCall?.body?.commentText).toContain('MR !101');
    expect(commentCall?.body?.commentText).toMatch(/→ `develop`/);
    expect(commentCall?.body?.commentText).toContain('(esperado: `pre-release`)');
  });

  it('devolve com motivo missing_proof', async () => {
    const user = userEvent.setup();
    let commentText = '';
    server.use(
      http.post('*/api/clickup/tasks/:taskId/tags/:tag', () =>
        HttpResponse.json({ success: true }),
      ),
      http.put('*/api/clickup/tasks/:taskId/status', () =>
        HttpResponse.json({ success: true }),
      ),
      http.post('*/api/clickup/tasks/:taskId/comments', async ({ request }) => {
        const body = (await request.json()) as { commentText?: string };
        commentText = body.commentText || '';
        return HttpResponse.json({ success: true });
      }),
    );

    wrap(
      <DevolverModal
        isOpen
        taskId="task-1"
        initialReasonId="missing_proof"
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    expect(screen.getByTestId('devolver-reason-select')).toHaveValue('missing_proof');
    await user.click(screen.getByTestId('confirm-devolver-btn'));

    await waitFor(() => {
      expect(commentText).toMatch(/prova de comportamento/i);
    });
  });
});
