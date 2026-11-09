import { describe, it, expect } from 'vitest';
import type { ClickUpTask } from '../../types/task';
import {
  getDiffLineChangeSize,
  sumDiffLineChangeSizes,
  getTaskChangeSizeSortKey,
  sortTasksByChangeSize,
  orderTasksForTable,
  formatChangeSizeLabel,
  formatFilesChangedLabel,
} from '../taskChangeSize';

function task(partial: Partial<ClickUpTask> & Pick<ClickUpTask, 'id' | 'name'>): ClickUpTask {
  return {
    custom_id: null,
    description: '',
    status: { status: 'code review', color: '#ffaa00', type: 'custom' },
    date_created: '1',
    date_updated: '1',
    creator: { id: 1, username: 'u', email: 'u@g4.com' },
    assignees: [],
    tags: [],
    url: `https://app.clickup.com/t/${partial.id}`,
    ...partial,
  };
}

describe('taskChangeSize', () => {
  describe('getDiffLineChangeSize / sumDiffLineChangeSizes', () => {
    it('soma additions + deletions das MRs abertas', () => {
      expect(getDiffLineChangeSize({ additions: 10, deletions: 3 })).toBe(13);
      expect(getDiffLineChangeSize(null)).toBe(0);
      expect(
        sumDiffLineChangeSizes([
          { additions: 10, deletions: 2 },
          { additions: 1, deletions: 0 },
          null,
        ]),
      ).toBe(13);
    });
  });

  describe('sortTasksByChangeSize', () => {
    it('ordena menores primeiro e joga sem tamanho para o fim', () => {
      const tasks = [
        task({ id: 'big', name: 'grande', change_size: 40 }),
        task({ id: 'tiny', name: 'pequena', change_size: 2 }),
        task({ id: 'unknown', name: 'sem stats' }),
        task({ id: 'mid', name: 'média', change_size: 10 }),
      ];

      expect(sortTasksByChangeSize(tasks).map((t) => t.id)).toEqual([
        'tiny',
        'mid',
        'big',
        'unknown',
      ]);
      expect(getTaskChangeSizeSortKey({ change_size: undefined })).toBe(Number.POSITIVE_INFINITY);
    });
  });

  describe('orderTasksForTable', () => {
    it('com sortBySize e groupBy: categoria primeiro, tamanho dentro do grupo', () => {
      const tasks = [
        task({
          id: 'ok-big',
          name: 'ok grande',
          change_size: 30,
          tags: [{ name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#0f0' }],
          has_front_ok: true,
          touches_frontend: true,
        }),
        task({
          id: 'pending-small',
          name: 'pendente pequena',
          change_size: 1,
          touches_frontend: true,
        }),
        task({
          id: 'ok-small',
          name: 'ok pequena',
          change_size: 2,
          tags: [{ name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#0f0' }],
          has_front_ok: true,
          touches_frontend: true,
        }),
      ];

      expect(
        orderTasksForTable(tasks, { groupBy: true, sortBySize: true }).map((t) => t.id),
      ).toEqual(['pending-small', 'ok-small', 'ok-big']);
    });
  });

  describe('formatChangeSizeLabel / formatFilesChangedLabel', () => {
    it('formata badges de linhas e de mudanças (arquivos)', () => {
      expect(formatChangeSizeLabel(1)).toBe('1 linha');
      expect(formatChangeSizeLabel(7)).toBe('7 linhas');
      expect(formatChangeSizeLabel(0)).toBeNull();
      expect(formatChangeSizeLabel(undefined)).toBeNull();
      expect(formatFilesChangedLabel(1)).toBe('1 mudança');
      expect(formatFilesChangedLabel(4)).toBe('4 mudanças');
      expect(formatFilesChangedLabel(0)).toBeNull();
    });
  });
});
