import fs from 'fs';
import path from 'path';
import type { ActivityEntry, ActivityFilters, ActivityResponse } from '../types/activity.js';
import {
  buildActivityStats,
  filterActivityEntries,
  listLogDates,
  readActivityEntriesFromLines,
} from '../utils/activityStats.js';

export {
  buildActivityStats,
  filterActivityEntries,
  listLogDates,
  parseActivityLine,
  readActivityEntriesFromLines,
} from '../utils/activityStats.js';

const DEFAULT_LOG_DIRS = [
  '/mnt/c/Users/caiod/.global-context/logs',
  '/home/caio/.global-context/logs',
];

export function resolveActivityLogsDir(
  env: NodeJS.ProcessEnv = process.env,
  candidates: string[] = DEFAULT_LOG_DIRS,
): string {
  const configured = (env.GCH_LOGS_DIR || '').trim();
  if (configured) return configured;
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

export function loadActivityEntriesFromDir(
  logsDir: string,
  days: number,
  now: Date = new Date(),
): ActivityEntry[] {
  const dates = listLogDates(now.toISOString(), days);
  const entries: ActivityEntry[] = [];

  for (const date of dates) {
    const filePath = path.join(logsDir, `${date}.jsonl`);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    entries.push(...readActivityEntriesFromLines(lines));
  }

  return entries.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
}

export function buildActivityResponse(
  filters: ActivityFilters = {},
  options: {
    logsDir?: string;
    now?: Date;
    env?: NodeJS.ProcessEnv;
  } = {},
): ActivityResponse {
  const now = options.now || new Date();
  const days = Math.max(1, Math.min(90, Number(filters.days) || 7));
  const logsDir = options.logsDir || resolveActivityLogsDir(options.env);
  const loaded = loadActivityEntriesFromDir(logsDir, days, now);
  const entries = filterActivityEntries(loaded, filters);
  const stats = buildActivityStats(entries, now.toISOString());
  const dates = listLogDates(now.toISOString(), days);

  return {
    entries,
    stats,
    meta: {
      days,
      logsDir,
      from: dates[0],
      to: dates[dates.length - 1],
    },
  };
}
