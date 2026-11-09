import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ActivityFeed } from '../ActivityFeed';
import type { CrActionEntry } from '../../../types/crAction';

const entries: CrActionEntry[] = [
  {
    id: '1',
    timestamp: '2026-11-09T16:15:31.862Z',
    action: 'devolver',
    taskId: 'task-1',
    taskCustomId: 'OUT-100',
    taskName: 'Filtro de equipe em campanhas',
    detail: 'base_errada',
  },
];

describe('ActivityFeed', () => {
  it('renders CR Web action history entries', () => {
    render(<ActivityFeed entries={entries} />);

    expect(screen.getByText('Devolver')).toBeInTheDocument();
    expect(screen.getByText('OUT-100')).toBeInTheDocument();
    expect(screen.getByText('Filtro de equipe em campanhas')).toBeInTheDocument();
    expect(screen.getByText('base_errada')).toBeInTheDocument();
  });

  it('shows empty state when there are no entries', () => {
    render(<ActivityFeed entries={[]} />);
    expect(screen.getByTestId('activity-feed-empty')).toBeInTheDocument();
  });
});
