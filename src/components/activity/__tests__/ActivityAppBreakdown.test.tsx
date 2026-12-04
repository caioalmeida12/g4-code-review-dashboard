import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActivityAppBreakdown } from '../ActivityAppBreakdown';

describe('ActivityAppBreakdown', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          apps: [
            { app: 'apps/flex-api-ts', files: 2, additions: 10, deletions: 1 },
            { app: 'apps/flex-case-front-end', files: 1, additions: 5, deletions: 2 },
          ],
        }),
      })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders persisted appsTouched without fetching', () => {
    render(
      <ActivityAppBreakdown
        entry={{
          mrIid: 10,
          projectPath: 'desenvolvimento/flex-platform',
          appsTouched: [{ app: 'apps/foo', files: 1, additions: 3, deletions: 0 }],
        }}
      />,
    );

    expect(screen.getByTestId('app-breakdown-table')).toBeInTheDocument();
    expect(screen.getByText('apps/foo')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('lazy-fetches app stats on click', async () => {
    const user = userEvent.setup();
    render(
      <ActivityAppBreakdown
        entry={{
          mrIid: 134,
          projectPath: 'desenvolvimento/flex-platform',
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /ver breakdown por app/i }));

    await waitFor(() => {
      expect(screen.getByText('apps/flex-api-ts')).toBeInTheDocument();
    });
    expect(fetch).toHaveBeenCalledWith(
      '/api/gitlab/mrs/134/app-stats?projectPath=desenvolvimento%2Fflex-platform',
    );
  });
});
