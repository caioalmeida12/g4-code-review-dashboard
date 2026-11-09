import { describe, it, expect } from 'vitest';
import {
  buildCrActionStats,
  filterCrActions,
  listCrActionDates,
  crActionLabel,
} from '../crActionStats';
import type { CrActionEntry } from '../../types/crAction';

const entries: CrActionEntry[] = [
  {
    id: '1',
    timestamp: '2026-11-09T10:00:00.000Z',
    action: 'approve_mr',
    taskId: 't1',
    taskCustomId: 'OUT-1',
    taskName: 'Filtro de equipe',
    mrIid: 10,
  },
  {
    id: '2',
    timestamp: '2026-11-09T11:00:00.000Z',
    action: 'devolver',
    taskId: 't2',
    taskCustomId: 'OUT-2',
    taskName: 'Bug pipeline',
    detail: 'base_errada',
  },
  {
    id: '3',
    timestamp: '2026-11-08T15:00:00.000Z',
    action: 'flush_advance',
    taskId: 't1',
    taskCustomId: 'OUT-1',
    taskName: 'Filtro de equipe',
  },
  {
    id: '4',
    timestamp: '2026-11-09T12:00:00.000Z',
    action: 'merge_mr',
    taskId: 't1',
    taskCustomId: 'OUT-1',
    taskName: 'Filtro de equipe',
    mrIid: 10,
  },
];

describe('crActionStats', () => {
  it('labels known actions in Portuguese', () => {
    expect(crActionLabel('devolver')).toBe('Devolver');
    expect(crActionLabel('flush_advance')).toBe('Flush → QA');
  });

  it('lists dates for the lookback window', () => {
    expect(listCrActionDates('2026-11-09', 3)).toEqual([
      '2026-11-07',
      '2026-11-08',
      '2026-11-09',
    ]);
  });

  it('filters by action and free text', () => {
    const filtered = filterCrActions(
      entries,
      {
        days: 7,
        action: 'devolver',
        q: 'pipeline',
      },
      new Date('2026-11-09T18:00:00.000Z'),
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0].taskCustomId).toBe('OUT-2');
  });

  it('builds dashboard stats and tasks touched', () => {
    const stats = buildCrActionStats(entries, '2026-11-09');
    expect(stats.total).toBe(4);
    expect(stats.todayTotal).toBe(3);
    expect(stats.uniqueTasks).toBe(2);
    expect(stats.byAction.approve_mr).toBe(1);
    expect(stats.byAction.devolver).toBe(1);
    expect(stats.byAction.merge_mr).toBe(1);
    expect(stats.tasksTouched[0].taskCustomId).toBe('OUT-1');
    expect(stats.tasksTouched[0].actionCount).toBe(3);
    expect(stats.tasksTouched[0].lastAction).toBe('merge_mr');
  });
});
