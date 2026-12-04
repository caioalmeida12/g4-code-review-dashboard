import fs from 'fs';
import path from 'path';
import type {
  CrActionAppTouch,
  CrActionChangeSize,
  CrActionEntry,
  CrActionFilters,
  CrActionInput,
  CrActionMetadata,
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

const STRING_FIELDS = [
  'taskId',
  'taskCustomId',
  'taskName',
  'clickupUrl',
  'mrUrl',
  'projectPath',
  'projectName',
  'sourceBranch',
  'targetBranch',
  'pipelineStatus',
  'reasonId',
  'detail',
] as const satisfies ReadonlyArray<keyof CrActionMetadata>;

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

function parseChangeSize(value: unknown): CrActionChangeSize | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const size = value as Record<string, unknown>;
  if (
    typeof size.files !== 'number' ||
    typeof size.additions !== 'number' ||
    typeof size.deletions !== 'number'
  ) {
    return undefined;
  }
  return {
    files: size.files,
    additions: size.additions,
    deletions: size.deletions,
  };
}

function parseAppsTouched(value: unknown): CrActionAppTouch[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const apps: CrActionAppTouch[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (
      typeof row.app !== 'string' ||
      typeof row.files !== 'number' ||
      typeof row.additions !== 'number' ||
      typeof row.deletions !== 'number'
    ) {
      continue;
    }
    apps.push({
      app: row.app,
      files: row.files,
      additions: row.additions,
      deletions: row.deletions,
    });
  }
  return apps.length > 0 ? apps : undefined;
}

function parseTagsApplied(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tags = value.filter((tag): tag is string => typeof tag === 'string');
  return tags.length > 0 ? tags : undefined;
}

/** Extrai metadata tipada de um objeto solto (input ou linha JSONL). */
export function pickCrActionMetadata(source: Record<string, unknown>): CrActionMetadata {
  const meta: CrActionMetadata = {};

  for (const field of STRING_FIELDS) {
    const value = source[field];
    if (typeof value === 'string' && value) {
      meta[field] = value;
    }
  }

  if (typeof source.mrIid === 'number') meta.mrIid = source.mrIid;
  if (typeof source.squash === 'boolean') meta.squash = source.squash;

  const changeSize = parseChangeSize(source.changeSize);
  if (changeSize) meta.changeSize = changeSize;

  const appsTouched = parseAppsTouched(source.appsTouched);
  if (appsTouched) meta.appsTouched = appsTouched;

  const tagsApplied = parseTagsApplied(source.tagsApplied);
  if (tagsApplied) meta.tagsApplied = tagsApplied;

  if (source.raw && typeof source.raw === 'object' && !Array.isArray(source.raw)) {
    meta.raw = source.raw as Record<string, unknown>;
  }

  return meta;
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
      ...pickCrActionMetadata(parsed),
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
    ...pickCrActionMetadata(input as unknown as Record<string, unknown>),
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
