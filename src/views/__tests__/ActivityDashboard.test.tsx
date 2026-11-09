import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setupServer } from 'msw/node';
import { handlers } from '../../api/mocks/handlers';
import { ActivityDashboard } from '../ActivityDashboard';

const server = setupServer(...handlers);

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ActivityDashboard page="activity" onChangePage={() => undefined} />
    </QueryClientProvider>,
  );
}

describe('ActivityDashboard', () => {
  beforeAll(() => server.listen());
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('shows CR Web action dashboard and history', async () => {
    renderPage();

    expect(screen.getByTestId('activity-page')).toBeInTheDocument();
    expect(screen.getByText('Dashboard de ações')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('activity-feed')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Filtro de equipe em campanhas').length).toBeGreaterThan(0);
    expect(screen.getByTestId('activity-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('activity-calendar')).toBeInTheDocument();
    expect(screen.getByText('Tarefas manipuladas')).toBeInTheDocument();
  });
});
