import fs from 'fs';
import path from 'path';
import type {
  CrActionEntry,
  CrActionFilters,
  CrActionInput,
  CrActionResponse,
  CrActionType,
} from '../types/crAction.js';
import {
  buildCrActionStats,
  filterCrActions,
  listCrActionDates,
} from '../utils/crActionStats.js';

const ACTION_TYPES: CrActionType[] = [
  'approve_mr',
  'merge_mr',
  'devolver',
  'return_pipeline',
  'return_conflict',
  'flush_advance',
  'flush_return',
  'pipeline_retry',
  'status_update',
  'tag',
  'comment',
];

export function resolveCrActionsStorePath(
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): string {
  const configured = (env.CR_ACTIONS_STORE || '').trim();
  if (configured) return configured;
  return path.join(cwd, '.data', 'cr-actions.jsonl');
}

function ensureDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function isActionType(value: unknown): value is CrActionType {
  return typeof value === 'string' && ACTION_TYPES.includes(value as CrActionType);
}

export function parseCrActionLine(line: string): CrActionEntry | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (!isActionType(parsed.action)) return null;
    if (typeof parsed.timestamp !== 'string') return null;
    const id =
      typeof parsed.id === 'string' && parsed.id
        ? parsed.id
        : `${parsed.timestamp}-${parsed.action}`;
    return {
      id,
      timestamp: parsed.timestamp,
      action: parsed.action,
      ...(typeof parsed.taskId === 'string' ? { taskId: parsed.taskId } : {}),
      ...(typeof parsed.taskCustomId === 'string'
        ? { taskCustomId: parsed.taskCustomId }
        : {}),
      ...(typeof parsed.taskName === 'string' ? { taskName: parsed.taskName } : {}),
      ...(typeof parsed.mrIid === 'number' ? { mrIid: parsed.mrIid } : {}),
      ...(typeof parsed.detail === 'string' ? { detail: parsed.detail } : {}),
    };
  } catch {
    return null;
  }
}

export function loadCrActions(storePath: string): CrActionEntry[] {
  if (!fs.existsSync(storePath)) return [];
  const content = fs.readFileSync(storePath, 'utf8');
  const entries: CrActionEntry[] = [];
  for (const line of content.split(/\r?\n/)) {
    const entry = parseCrActionLine(line);
    if (entry) entries.push(entry);
  }
  return entries.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
}

export function appendCrAction(
  input: CrActionInput,
  options: { storePath?: string; now?: Date } = {},
): CrActionEntry {
  const now = options.now || new Date();
  const storePath = options.storePath || resolveCrActionsStorePath();
  const entry: CrActionEntry = {
    id: `${now.toISOString()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: input.timestamp || now.toISOString(),
    action: input.action,
    ...(input.taskId ? { taskId: input.taskId } : {}),
    ...(input.taskCustomId ? { taskCustomId: input.taskCustomId } : {}),
    ...(input.taskName ? { taskName: input.taskName } : {}),
    ...(typeof input.mrIid === 'number' ? { mrIid: input.mrIid } : {}),
    ...(input.detail ? { detail: input.detail } : {}),
  };

  ensureDir(storePath);
  fs.appendFileSync(storePath, `${JSON.stringify(entry)}\n`, 'utf8');
  return entry;
}

export function buildCrActionResponse(
  filters: CrActionFilters = {},
  options: { storePath?: string; now?: Date } = {},
): CrActionResponse {
  const now = options.now || new Date();
  const days = Math.max(1, Math.min(400, Number(filters.days) || 7));
  const storePath = options.storePath || resolveCrActionsStorePath();
  const loaded = loadCrActions(storePath);
  const entries = filterCrActions(loaded, { ...filters, days }, now);
  const stats = buildCrActionStats(entries, now.toISOString());
  const dates = listCrActionDates(now.toISOString(), days);

  return {
    entries,
    stats,
    meta: {
      days,
      storePath,
      from: dates[0],
      to: dates[dates.length - 1],
    },
  };
}
