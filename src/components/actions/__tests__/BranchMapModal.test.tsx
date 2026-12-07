import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BranchMapModal } from '../BranchMapModal';

function renderModal() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BranchMapModal isOpen onClose={() => undefined} />
    </QueryClientProvider>,
  );
}

describe('BranchMapModal', () => {
  it('mostra o mapa vigente, interpreta um aviso e salva', async () => {
    const user = userEvent.setup();
    renderModal();

    expect(await screen.findByText('[Antecipar 26.7]')).toBeInTheDocument();
    expect(screen.getByText('Encerrando')).toBeInTheDocument();
    expect(screen.getByText(/Última atualização/)).toBeInTheDocument();

    await user.click(screen.getByTestId('branch-map-tab-paste'));
    fireEvent.change(screen.getByTestId('branch-map-paste'), {
      target: { value: '[Antecipar 26.8] - release. Encerrada.' },
    });
    await user.click(screen.getByTestId('branch-map-parse-btn'));

    expect(screen.getAllByDisplayValue('[Antecipar 26.8]').length).toBeGreaterThan(0);
    expect(screen.getByDisplayValue('release')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeChecked();

    await user.click(screen.getByTestId('branch-map-save-btn'));
    await waitFor(() => {
      expect(screen.getByText('[Antecipar 26.8]')).toBeInTheDocument();
    });
  });
});
