import React, { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProofAttestationBlock } from '../ProofAttestationBlock';

function Harness({
  onProofNotFound,
}: {
  onProofNotFound?: () => void | Promise<void>;
}) {
  const [attested, setAttested] = useState(false);
  return (
    <ProofAttestationBlock
      taskId="task-1"
      taskUrl="https://app.clickup.com/t/task-1"
      attested={attested}
      onAttestedChange={setAttested}
      syncSession={false}
      onProofNotFound={onProofNotFound}
    />
  );
}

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

describe('ProofAttestationBlock', () => {
  it('mostra botão de devolver só após marcar não encontrei no toggle', async () => {
    const user = userEvent.setup();
    const onProofNotFound = vi.fn();
    wrap(<Harness onProofNotFound={onProofNotFound} />);

    expect(screen.queryByTestId('proof-not-found-return-btn')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('proof-toggle-not-found'));
    expect(screen.getByTestId('proof-not-found-return-btn')).toBeInTheDocument();

    await user.click(screen.getByTestId('proof-not-found-return-btn'));
    await waitFor(() => {
      expect(onProofNotFound).toHaveBeenCalled();
    });
  });

  it('alterna vi / não encontrei no mesmo toggle da seção de comentários', async () => {
    const user = userEvent.setup();
    wrap(<Harness onProofNotFound={vi.fn()} />);

    await user.click(screen.getByTestId('proof-toggle-seen'));
    expect(screen.getByTestId('proof-toggle-seen')).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByTestId('proof-toggle-not-found'));
    expect(screen.getByTestId('proof-toggle-seen')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('proof-toggle-not-found')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
