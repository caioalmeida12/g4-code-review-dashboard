import { describe, it, expect } from 'vitest';
import {
  parseActivityLine,
  filterActivityEntries,
  buildActivityStats,
  listLogDates,
  readActivityEntriesFromLines,
} from '../activityStats';
import type { ActivityEntry } from '../../types/activity';

const sampleEntries: ActivityEntry[] = [
  {
    timestamp: '2026-11-09T10:00:00.000Z',
    agent: 'Cursor',
    description: 'Começa fix do filtro',
    tag: 'bugfix',
    status: 'started',
    task_ref: 'task-a',
    files: [],
    summary: '',
  },
  {
    timestamp: '2026-11-09T11:00:00.000Z',
    agent: 'Cursor',
    description: 'Fix do filtro concluído',
    tag: 'bugfix',
    status: 'completed',
    task_ref: 'task-a',
    files: [{ path: 'a.ts', action: 'modified' }],
    summary: 'Pronto',
  },
  {
    timestamp: '2026-11-08T15:00:00.000Z',
    agent: 'Antigravity',
    description: 'Review em lote interrompido',
    tag: 'review',
    status: 'interrupted',
    task_ref: 'task-b',
    files: [],
    summary: 'Parou no gate',
  },
  {
    timestamp: '2026-11-09T12:00:00.000Z',
    agent: 'Cursor',
    description: 'Dashboard de atividade',
    tag: 'feature',
    status: 'started',
    task_ref: 'task-c',
    files: [],
    summary: '',
  },
];

describe('activityStats', () => {
  describe('parseActivityLine', () => {
    it('parses a valid JSONL activity entry', () => {
      const line = JSON.stringify({
        timestamp: '2026-11-09T14:42:17.446Z',
        agent: 'Cursor',
        description: 'Investigar bug',
        tag: 'bugfix',
        status: 'started',
        task_ref: 'ref-1',
        files: [{ path: 'x.ts', action: 'read', reason: 'contexto' }],
        summary: 'ok',
      });

      expect(parseActivityLine(line)).toEqual({
        timestamp: '2026-11-09T14:42:17.446Z',
        agent: 'Cursor',
        description: 'Investigar bug',
        tag: 'bugfix',
        status: 'started',
        task_ref: 'ref-1',
        files: [{ path: 'x.ts', action: 'read', reason: 'contexto' }],
        summary: 'ok',
      });
    });

    it('returns null for blank or invalid lines', () => {
      expect(parseActivityLine('')).toBeNull();
      expect(parseActivityLine('   ')).toBeNull();
      expect(parseActivityLine('{broken')).toBeNull();
      expect(parseActivityLine(JSON.stringify({ description: 'sem status' }))).toBeNull();
    });
  });

  describe('readActivityEntriesFromLines', () => {
    it('skips invalid lines and keeps valid ones', () => {
      const lines = [
        '',
        JSON.stringify(sampleEntries[0]),
        'not-json',
        JSON.stringify(sampleEntries[1]),
      ];
      expect(readActivityEntriesFromLines(lines)).toHaveLength(2);
    });
  });

  describe('listLogDates', () => {
    it('lists YYYY-MM-DD dates covering the lookback window inclusive', () => {
      expect(listLogDates('2026-11-09', 1)).toEqual(['2026-11-09']);
      expect(listLogDates('2026-11-09', 3)).toEqual([
        '2026-11-07',
        '2026-11-08',
        '2026-11-09',
      ]);
    });
  });

  describe('filterActivityEntries', () => {
    it('filters by tag, status, agent and free text', () => {
      const filtered = filterActivityEntries(sampleEntries, {
        tag: 'bugfix',
        status: 'completed',
        agent: 'Cursor',
        q: 'filtro',
      });
      expect(filtered).toHaveLength(1);
      expect(filtered[0].task_ref).toBe('task-a');
    });
  });

  describe('buildActivityStats', () => {
    it('aggregates by status/tag/agent and lists open task refs', () => {
      const stats = buildActivityStats(sampleEntries, '2026-11-09');

      expect(stats.total).toBe(4);
      expect(stats.byStatus).toEqual({
        started: 2,
        completed: 1,
        interrupted: 1,
        blocked: 0,
      });
      expect(stats.byTag.bugfix).toBe(2);
      expect(stats.byTag.feature).toBe(1);
      expect(stats.byAgent.Cursor).toBe(3);
      expect(stats.todayTotal).toBe(3);
      expect(stats.openTaskRefs).toEqual([
        {
          task_ref: 'task-c',
          description: 'Dashboard de atividade',
          timestamp: '2026-11-09T12:00:00.000Z',
          tag: 'feature',
          agent: 'Cursor',
        },
      ]);
    });
  });
});
