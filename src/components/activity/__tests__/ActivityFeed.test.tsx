import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActivityFeed } from '../ActivityFeed';
import type { ActivityEntry } from '../../../types/activity';

const entries: ActivityEntry[] = [
  {
    timestamp: '2026-11-09T16:15:31.862Z',
    agent: 'Cursor',
    description: 'Página de histórico + dashboard no CR Web',
    tag: 'feature',
    status: 'started',
    task_ref: 'cr-web-activity-dashboard',
    files: [{ path: 'src/App.tsx', action: 'modified', reason: 'rota' }],
    summary: 'Implementação em andamento',
  },
];

describe('ActivityFeed', () => {
  it('renders history entries and expands details', async () => {
    const user = userEvent.setup();
    render(<ActivityFeed entries={entries} />);

    expect(screen.getByText('Página de histórico + dashboard no CR Web')).toBeInTheDocument();
    expect(screen.getByText('cr-web-activity-dashboard')).toBeInTheDocument();

    await user.click(screen.getByTestId('activity-row'));
    expect(screen.getByTestId('activity-details')).toBeInTheDocument();
    expect(screen.getByText('Implementação em andamento')).toBeInTheDocument();
    expect(screen.getByText('src/App.tsx')).toBeInTheDocument();
  });

  it('shows empty state when there are no entries', () => {
    render(<ActivityFeed entries={[]} />);
    expect(screen.getByTestId('activity-feed-empty')).toBeInTheDocument();
  });
});
