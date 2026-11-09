import type {
  CrActionEntry,
  CrActionFilters,
  CrActionStats,
  CrActionType,
} from '../types/crAction.js';

const ACTION_LABELS: Record<CrActionType, string> = {
  approve_mr: 'Aprovar MR',
  merge_mr: 'Mergear MR',
  devolver: 'Devolver',
  return_pipeline: 'Devolver (pipeline)',
  return_conflict: 'Devolver (conflito)',
  flush_advance: 'Flush → QA',
  flush_return: 'Flush → correção',
  pipeline_retry: 'Retry pipeline',
  status_update: 'Status',
  tag: 'Tag',
  comment: 'Comentário',
};

export function crActionLabel(action: CrActionType): string {
  return ACTION_LABELS[action] || action;
}

function toDateKey(isoDate: string): string {
  return isoDate.slice(0, 10);
}

export function listCrActionDates(anchorDate: string, days: number): string[] {
  const safeDays = Math.max(1, Math.floor(days));
  const anchor = new Date(`${toDateKey(anchorDate)}T00:00:00.000Z`);
  const dates: string[] = [];
  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const d = new Date(anchor);
    d.setUTCDate(anchor.getUTCDate() - offset);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export function filterCrActions(
  entries: CrActionEntry[],
  filters: CrActionFilters = {},
  now: Date = new Date(),
): CrActionEntry[] {
  const action = (filters.action || '').trim();
  const q = (filters.q || '').trim().toLowerCase();
  const days = Math.max(1, Number(filters.days) || 7);
  const dates = new Set(listCrActionDates(now.toISOString(), days));

  return entries.filter((entry) => {
    if (!dates.has(toDateKey(entry.timestamp))) return false;
    if (action && entry.action !== action) return false;
    if (q) {
      const haystack = [
        entry.action,
        crActionLabel(entry.action),
        entry.taskId || '',
        entry.taskCustomId || '',
        entry.taskName || '',
        entry.detail || '',
        entry.mrIid ? String(entry.mrIid) : '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function buildCrActionStats(entries: CrActionEntry[], todayDate: string): CrActionStats {
  const todayKey = toDateKey(todayDate);
  const byAction: Partial<Record<CrActionType, number>> = {};
  let todayTotal = 0;
  const byTask = new Map<
    string,
    {
      taskId: string;
      taskCustomId?: string;
      taskName?: string;
      actionCount: number;
      lastAction: CrActionType;
      lastTimestamp: string;
    }
  >();

  for (const entry of entries) {
    byAction[entry.action] = (byAction[entry.action] || 0) + 1;
    if (toDateKey(entry.timestamp) === todayKey) todayTotal += 1;

    const key = entry.taskId || entry.taskCustomId || entry.id;
    const prev = byTask.get(key);
    if (!prev) {
      byTask.set(key, {
        taskId: entry.taskId || key,
        ...(entry.taskCustomId ? { taskCustomId: entry.taskCustomId } : {}),
        ...(entry.taskName ? { taskName: entry.taskName } : {}),
        actionCount: 1,
        lastAction: entry.action,
        lastTimestamp: entry.timestamp,
      });
    } else {
      prev.actionCount += 1;
      if (entry.timestamp > prev.lastTimestamp) {
        prev.lastAction = entry.action;
        prev.lastTimestamp = entry.timestamp;
        if (entry.taskCustomId) prev.taskCustomId = entry.taskCustomId;
        if (entry.taskName) prev.taskName = entry.taskName;
        if (entry.taskId) prev.taskId = entry.taskId;
      }
    }
  }

  const tasksTouched = [...byTask.values()].sort((a, b) =>
    a.lastTimestamp < b.lastTimestamp ? 1 : -1,
  );

  return {
    total: entries.length,
    todayTotal,
    uniqueTasks: tasksTouched.length,
    byAction,
    tasksTouched,
  };
}
