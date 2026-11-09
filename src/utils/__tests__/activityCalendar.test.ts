import { describe, it, expect } from 'vitest';
import { activityLevel, buildActivityCalendar } from '../activityCalendar';
import type { CrActionEntry } from '../../types/crAction';

function entry(date: string, id: string): CrActionEntry {
  return {
    id,
    timestamp: `${date}T12:00:00.000Z`,
    action: 'approve_mr',
    taskId: `t-${id}`,
  };
}

describe('activityCalendar', () => {
  it('maps counts to github-like intensity levels', () => {
    expect(activityLevel(0, 8)).toBe(0);
    expect(activityLevel(1, 8)).toBe(1);
    expect(activityLevel(3, 8)).toBe(2);
    expect(activityLevel(5, 8)).toBe(3);
    expect(activityLevel(8, 8)).toBe(4);
  });

  it('builds a sunday-start week grid covering the requested weeks', () => {
    // 2026-11-09 is a Monday
    const now = new Date('2026-11-09T18:00:00.000Z');
    const model = buildActivityCalendar(
      [
        entry('2026-11-09', '1'),
        entry('2026-11-09', '2'),
        entry('2026-11-08', '3'),
        entry('2026-10-01', '4'),
      ],
      { weeks: 4, now },
    );

    expect(model.weeks).toHaveLength(4);
    expect(model.weeks[0]).toHaveLength(7);
    expect(model.weeks[0][0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // first cell of each week is Sunday
    for (const week of model.weeks) {
      expect(new Date(`${week[0].date}T00:00:00.000Z`).getUTCDay()).toBe(0);
    }

    const today = model.days.find((d) => d.date === '2026-11-09');
    expect(today?.count).toBe(2);
    expect(today?.level).toBeGreaterThan(0);
    expect(model.total).toBe(3); // 10-01 is outside 4 weeks ending mid-Nov 2026? check range
  });

  it('does not count future padding cells after today', () => {
    const now = new Date('2026-11-09T18:00:00.000Z');
    const model = buildActivityCalendar([entry('2026-11-09', '1')], { weeks: 1, now });
    const future = model.days.filter((d) => d.date > '2026-11-09');
    expect(future.every((d) => d.count === 0 && d.inRange === false)).toBe(true);
  });
});
