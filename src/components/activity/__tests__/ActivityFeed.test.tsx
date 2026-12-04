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

  it('renders ClickUp and MR links from entry metadata', () => {
    render(
      <ActivityFeed
        entries={[
          {
            id: '2',
            timestamp: '2026-11-09T17:00:00.000Z',
            action: 'merge_mr',
            taskId: '17tmpu8jgnt',
            taskName: 'Merge monorepo',
            clickupUrl: 'https://app.clickup.com/t/17tmpu8jgnt',
            mrIid: 134,
            mrUrl: 'https://git.example/desenvolvimento/flex-platform/-/merge_requests/134',
            projectPath: 'desenvolvimento/flex-platform',
          },
        ]}
      />,
    );

    const clickup = screen.getByRole('link', { name: /clickup/i });
    const mr = screen.getByRole('link', { name: /mr !134/i });
    expect(clickup).toHaveAttribute('href', 'https://app.clickup.com/t/17tmpu8jgnt');
    expect(clickup).toHaveAttribute('target', '_blank');
    expect(clickup).toHaveAttribute('rel', expect.stringContaining('noreferrer'));
    expect(mr).toHaveAttribute(
      'href',
      'https://git.example/desenvolvimento/flex-platform/-/merge_requests/134',
    );
  });

  it('does not break when urls are missing', () => {
    render(
      <ActivityFeed
        entries={[
          {
            id: '3',
            timestamp: '2026-11-09T17:05:00.000Z',
            action: 'flush_advance',
            detail: 'ok',
          },
        ]}
      />,
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('ok')).toBeInTheDocument();
  });
});
