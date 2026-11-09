import type {
  ActivityEntry,
  ActivityFile,
  ActivityFilters,
  ActivityStats,
  ActivityStatus,
} from '../types/activity.js';

const ACTIVITY_STATUSES: ActivityStatus[] = ['started', 'completed', 'interrupted', 'blocked'];

function isActivityStatus(value: unknown): value is ActivityStatus {
  return typeof value === 'string' && ACTIVITY_STATUSES.includes(value as ActivityStatus);
}

function normalizeFiles(raw: unknown): ActivityFile[] {
  if (!Array.isArray(raw)) return [];
  const files: ActivityFile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const pathValue = (item as { path?: unknown }).path;
    const action = (item as { action?: unknown }).action;
    if (typeof pathValue !== 'string' || typeof action !== 'string') continue;
    if (!['created', 'modified', 'deleted', 'read'].includes(action)) continue;
    const reason = (item as { reason?: unknown }).reason;
    files.push({
      path: pathValue,
      action: action as ActivityFile['action'],
      ...(typeof reason === 'string' ? { reason } : {}),
    });
  }
  return files;
}

export function parseActivityLine(line: string): ActivityEntry | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (typeof parsed.description !== 'string') return null;
    if (typeof parsed.tag !== 'string') return null;
    if (!isActivityStatus(parsed.status)) return null;
    if (typeof parsed.timestamp !== 'string') return null;

    return {
      timestamp: parsed.timestamp,
      agent: typeof parsed.agent === 'string' ? parsed.agent : 'unknown',
      description: parsed.description,
      tag: parsed.tag,
      status: parsed.status,
      ...(typeof parsed.task_ref === 'string' ? { task_ref: parsed.task_ref } : {}),
      files: normalizeFiles(parsed.files),
      ...(typeof parsed.summary === 'string' ? { summary: parsed.summary } : {}),
    };
  } catch {
    return null;
  }
}

export function readActivityEntriesFromLines(lines: string[]): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  for (const line of lines) {
    const entry = parseActivityLine(line);
    if (entry) entries.push(entry);
  }
  return entries;
}

function toDateKey(isoDate: string): string {
  return isoDate.slice(0, 10);
}

export function listLogDates(anchorDate: string, days: number): string[] {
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

export function filterActivityEntries(
  entries: ActivityEntry[],
  filters: ActivityFilters = {},
): ActivityEntry[] {
  const tag = (filters.tag || '').trim().toLowerCase();
  const status = (filters.status || '').trim().toLowerCase();
  const agent = (filters.agent || '').trim().toLowerCase();
  const q = (filters.q || '').trim().toLowerCase();

  return entries.filter((entry) => {
    if (tag && entry.tag.toLowerCase() !== tag) return false;
    if (status && entry.status !== status) return false;
    if (agent && entry.agent.toLowerCase() !== agent) return false;
    if (q) {
      const haystack = [
        entry.description,
        entry.summary || '',
        entry.task_ref || '',
        entry.tag,
        entry.agent,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function emptyByStatus(): Record<ActivityStatus, number> {
  return { started: 0, completed: 0, interrupted: 0, blocked: 0 };
}

export function buildActivityStats(entries: ActivityEntry[], todayDate: string): ActivityStats {
  const byStatus = emptyByStatus();
  const byTag: Record<string, number> = {};
  const byAgent: Record<string, number> = {};
  const todayKey = toDateKey(todayDate);
  let todayTotal = 0;

  const latestByRef = new Map<string, ActivityEntry>();

  for (const entry of entries) {
    byStatus[entry.status] += 1;
    byTag[entry.tag] = (byTag[entry.tag] || 0) + 1;
    byAgent[entry.agent] = (byAgent[entry.agent] || 0) + 1;
    if (toDateKey(entry.timestamp) === todayKey) todayTotal += 1;

    if (entry.task_ref) {
      const prev = latestByRef.get(entry.task_ref);
      if (!prev || prev.timestamp < entry.timestamp) {
        latestByRef.set(entry.task_ref, entry);
      }
    }
  }

  const openTaskRefs = [...latestByRef.values()]
    .filter((entry) => entry.status === 'started')
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
    .map((entry) => ({
      task_ref: entry.task_ref as string,
      description: entry.description,
      timestamp: entry.timestamp,
      tag: entry.tag,
      agent: entry.agent,
    }));

  return {
    total: entries.length,
    byStatus,
    byTag,
    byAgent,
    openTaskRefs,
    todayTotal,
  };
}
