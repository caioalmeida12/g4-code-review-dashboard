import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActivityCalendar } from '../ActivityCalendar';
import type { CrActionEntry } from '../../../types/crAction';

const entries: CrActionEntry[] = [
  {
    id: '1',
    timestamp: '2026-11-09T12:00:00.000Z',
    action: 'approve_mr',
    taskId: 't1',
    taskName: 'Task A',
  },
  {
    id: '2',
    timestamp: '2026-11-09T13:00:00.000Z',
    action: 'devolver',
    taskId: 't2',
  },
];

describe('ActivityCalendar', () => {
  it('renders the heatmap and selects a day', async () => {
    const user = userEvent.setup();
    const onSelectDate = vi.fn();

    render(
      <ActivityCalendar
        entries={entries}
        weeks={4}
        now={new Date('2026-11-09T18:00:00.000Z')}
        onSelectDate={onSelectDate}
      />,
    );

    expect(screen.getByTestId('activity-calendar')).toBeInTheDocument();
    expect(screen.getByText(/ações em/i)).toBeInTheDocument();

    await user.click(screen.getByTestId('calendar-day-2026-11-09'));
    expect(onSelectDate).toHaveBeenCalledWith('2026-11-09');
  });
});
