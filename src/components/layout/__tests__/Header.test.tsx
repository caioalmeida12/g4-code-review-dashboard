import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Header } from '../Header';

describe('Header', () => {
  it('offers a Dashboard button that navigates to the activity page', async () => {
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

    await user.click(screen.getByTestId('goto-activity-dashboard-btn'));
    expect(onChangePage).toHaveBeenCalledWith('activity');
  });
});
