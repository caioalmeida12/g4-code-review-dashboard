import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Header } from '../Header';

describe('Header', () => {
  it('navigates via the CR/Dashboard slider only', async () => {
    const user = userEvent.setup();
    const onChangePage = vi.fn();

    render(
      <Header
        taskCount={3}
        onRefresh={() => undefined}
        page="review"
        onChangePage={onChangePage}
      />,
    );

    expect(screen.queryByText('Code Review Dashboard')).not.toBeInTheDocument();
    expect(screen.getByTestId('theme-toggle')).toBeInTheDocument();
    expect(screen.queryByTestId('goto-activity-dashboard-btn')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('nav-activity'));
    expect(onChangePage).toHaveBeenCalledWith('activity');
  });
});
