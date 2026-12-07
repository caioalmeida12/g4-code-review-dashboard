import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BatchFeedbackModal } from '../BatchFeedbackModal';

describe('BatchFeedbackModal', () => {
  it('alterna o modo e copia o texto', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <BatchFeedbackModal
          isOpen
          onClose={() => undefined}
          tasks={[
            {
              id: '86ak975k2',
              url: 'https://app.clickup.com/t/3034181/86ak975k2',
              name: 'Filtro',
              status: { status: 'qa' },
            },
            {
              id: '86ak3x5wr',
              url: 'https://app.clickup.com/t/3034181/86ak3x5wr',
              name: 'Header',
              status: { status: 'pendência/correção' },
              has_conflicts: true,
            },
          ]}
        />
      </QueryClientProvider>,
    );

    const textarea = await screen.findByTestId('feedback-text');
    await waitFor(() => {
      expect(textarea).toHaveValue(
        [
          'https://app.clickup.com/t/3034181/86ak975k2 - QA',
          'https://app.clickup.com/t/3034181/86ak3x5wr - Correção (conflito)',
        ].join('\n'),
      );
    });

    await user.click(screen.getByTestId('feedback-mode-detailed'));
    expect((screen.getByTestId('feedback-text') as HTMLTextAreaElement).value).toContain(
      'Finalizei as 2 tarefas: 1 QA, 1 Correção',
    );

    await user.click(screen.getByTestId('copy-feedback-btn'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Finalizei as 2 tarefas'));
    expect(screen.getByTestId('copy-feedback-btn')).toHaveTextContent('Copiado!');
  });
});
