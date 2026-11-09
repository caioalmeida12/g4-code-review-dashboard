import type { ClickUpTask } from '../types/task';
import { getTaskCategory, TASK_CATEGORIES } from './taskCategories';

/** Linhas modificadas = additions + deletions (tamanho da revisão). */
export function getDiffLineChangeSize(stats: {
  additions?: number | null;
  deletions?: number | null;
} | null | undefined): number {
  if (!stats) return 0;
  const additions = Number(stats.additions) || 0;
  const deletions = Number(stats.deletions) || 0;
  return Math.max(0, additions) + Math.max(0, deletions);
}

export function sumDiffLineChangeSizes(
  statsList: Array<{ additions?: number | null; deletions?: number | null } | null | undefined>,
): number {
  return statsList.reduce<number>((sum, stats) => sum + getDiffLineChangeSize(stats), 0);
}

/** Tasks sem tamanho conhecido vão para o fim (revisão "simples" primeiro). */
export function getTaskChangeSizeSortKey(task: Pick<ClickUpTask, 'change_size'>): number {
  const size = task.change_size;
  if (size == null || !Number.isFinite(size) || size < 0) {
    return Number.POSITIVE_INFINITY;
  }
  return size;
}

export function sortTasksByChangeSize<T extends Pick<ClickUpTask, 'change_size' | 'id'>>(
  tasks: T[],
  direction: 'asc' | 'desc' = 'asc',
): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...tasks].sort((a, b) => {
    const sizeDiff = (getTaskChangeSizeSortKey(a) - getTaskChangeSizeSortKey(b)) * sign;
    if (sizeDiff !== 0) return sizeDiff;
    return String(a.id).localeCompare(String(b.id));
  });
}

/**
 * Ordena a listagem: opcionalmente por categoria (groupBy) e/ou por tamanho.
 * Com os dois ativos: categoria primeiro, tamanho dentro do grupo.
 */
export function orderTasksForTable(
  tasks: ClickUpTask[],
  options: { groupBy?: boolean; sortBySize?: boolean } = {},
): ClickUpTask[] {
  const { groupBy = false, sortBySize = false } = options;
  if (!groupBy && !sortBySize) return tasks;

  return [...tasks].sort((a, b) => {
    if (groupBy) {
      const catDiff =
        TASK_CATEGORIES[getTaskCategory(a)].order - TASK_CATEGORIES[getTaskCategory(b)].order;
      if (catDiff !== 0) return catDiff;
    }
    if (sortBySize) {
      const sizeDiff = getTaskChangeSizeSortKey(a) - getTaskChangeSizeSortKey(b);
      if (sizeDiff !== 0) return sizeDiff;
    }
    return String(a.id).localeCompare(String(b.id));
  });
}

export function formatChangeSizeLabel(changeSize: number | null | undefined): string | null {
  if (changeSize == null || !Number.isFinite(changeSize) || changeSize <= 0) {
    return null;
  }
  return changeSize === 1 ? '1 linha' : `${changeSize} linhas`;
}

export function formatFilesChangedLabel(filesChanged: number | null | undefined): string | null {
  if (filesChanged == null || !Number.isFinite(filesChanged) || filesChanged <= 0) {
    return null;
  }
  return filesChanged === 1 ? '1 mudança' : `${filesChanged} mudanças`;
}
