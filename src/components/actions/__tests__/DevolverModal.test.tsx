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
        initialReasonId="homolog_wrong_base"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    expect(screen.getByTestId('devolver-reason-select')).toHaveValue('homolog_wrong_base');
    await user.click(screen.getByTestId('confirm-devolver-btn'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });

    expect(calls.some((c) => c.url.includes('/tags/cr-corrigir'))).toBe(true);
    expect(calls.some((c) => c.body?.status === 'em correção')).toBe(true);
    expect(
      calls.some(
        (c) =>
          typeof c.body?.commentText === 'string' &&
          c.body.commentText.includes('pre-release'),
      ),
    ).toBe(true);
  });
});
