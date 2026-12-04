import type { CrActionAppTouch } from '../types/crAction.js';

export interface DiffPathInput {
  new_path?: string | null;
  old_path?: string | null;
  diff?: string | null;
}

export interface BuildAppChangeStatsOptions {
  projectPath?: string;
}

function normalizeProjectPath(projectPath: string): string {
  return projectPath.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
}

export function projectNameFromPath(projectPath: string | undefined | null): string {
  const normalized = normalizeProjectPath(projectPath || '');
  if (!normalized) return 'project';
  const parts = normalized.split('/');
  return parts[parts.length - 1] || 'project';
}

export function isFlexUcProjectPath(projectPath: string | undefined | null): boolean {
  const path = normalizeProjectPath(projectPath || '');
  return path === 'flex-uc' || path.endsWith('/flex-uc');
}

export function isFlexPlatformProjectPath(projectPath: string | undefined | null): boolean {
  const path = normalizeProjectPath(projectPath || '');
  return path === 'flex-platform' || path.endsWith('/flex-platform');
}

export function isMonorepoProjectPath(projectPath: string | undefined | null): boolean {
  return isFlexPlatformProjectPath(projectPath) || isFlexUcProjectPath(projectPath);
}

export function countPatchLines(diff: string | null | undefined): {
  additions: number;
  deletions: number;
} {
  if (!diff) return { additions: 0, deletions: 0 };
  let additions = 0;
  let deletions = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+') && !line.startsWith('+++')) additions += 1;
    if (line.startsWith('-') && !line.startsWith('---')) deletions += 1;
  }
  return { additions, deletions };
}

/** Primeiro segmento útil: apps/<nome>, packages/<nome> ou other. */
export function appBucketForPath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts[0] === 'apps' && parts[1]) return `apps/${parts[1]}`;
  if (parts[0] === 'packages' && parts[1]) return `packages/${parts[1]}`;
  return 'other';
}

/**
 * Agrupa diffs por app/package em monorepos; fora disso usa o nome do projeto
 * como bucket único.
 */
export function buildAppChangeStats(
  diffs: DiffPathInput[],
  options: BuildAppChangeStatsOptions = {},
): CrActionAppTouch[] {
  const monorepo = isMonorepoProjectPath(options.projectPath);
  const fallbackApp = projectNameFromPath(options.projectPath);
  const buckets = new Map<string, CrActionAppTouch>();

  for (const file of diffs) {
    const filePath = (file.new_path || file.old_path || '').trim();
    if (!filePath) continue;
    const app = monorepo ? appBucketForPath(filePath) : fallbackApp;
    const { additions, deletions } = countPatchLines(file.diff);
    const current = buckets.get(app) || { app, files: 0, additions: 0, deletions: 0 };
    current.files += 1;
    current.additions += additions;
    current.deletions += deletions;
    buckets.set(app, current);
  }

  return [...buckets.values()].sort((a, b) => a.app.localeCompare(b.app));
}
