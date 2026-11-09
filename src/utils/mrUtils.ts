import type { GitLabMR } from '../types/mr';

/** Próximo MR na lista da task após o atual; null se for o último ou não estiver na lista. */
export function getNextMrIid(
  mrs: Array<Pick<GitLabMR, 'iid' | 'id'> | { iid?: number; id?: number }>,
  currentMrIid: number,
): number | null {
  const iids = mrs
    .map((m) => (typeof m.iid === 'number' ? m.iid : m.id))
    .filter((id): id is number => typeof id === 'number' && !Number.isNaN(id));
  const idx = iids.findIndex((id) => id === currentMrIid);
  if (idx === -1 || idx >= iids.length - 1) return null;
  return iids[idx + 1] ?? null;
}

export function areAllDiffFilesViewed(
  filePaths: string[],
  viewedFiles: Iterable<string>,
): boolean {
  if (filePaths.length === 0) return false;
  const viewed = new Set(viewedFiles);
  return filePaths.every((path) => viewed.has(path));
}

export interface MrSyncInput {
  detailed_merge_status?: string | null;
  merge_status?: string | null;
  has_conflicts?: boolean | null;
  diverged_commits_count?: number | null;
}

export interface DiscussionNoteLike {
  resolvable?: boolean;
  resolved?: boolean;
  body?: string;
}

export interface DiscussionLike {
  notes?: DiscussionNoteLike[];
}

/**
 * MR sincronizada à base: sem conflito, sem need_rebase e sem commits divergidos.
 */
export function isMrSyncedToTarget(mr: MrSyncInput): boolean {
  if (mr.has_conflicts) return false;
  const status = (mr.detailed_merge_status || mr.merge_status || '').toLowerCase();
  if (status === 'need_rebase' || status === 'conflict' || status === 'cannot_be_merged') {
    return false;
  }
  if (typeof mr.diverged_commits_count === 'number' && mr.diverged_commits_count > 0) {
    return false;
  }
  return true;
}

export function hasUnresolvedDiscussions(discussions: DiscussionLike[] | null | undefined): boolean {
  if (!discussions || discussions.length === 0) return false;
  return discussions.some((disc) =>
    (disc.notes || []).some((note) => note.resolvable === true && note.resolved !== true),
  );
}

/**
 * MR do monorepo pai (flex-platform): CR mergeia; repos separados só aprovam.
 */
export function isFlexPlatformMr(mr: Partial<GitLabMR> | null | undefined): boolean {
  if (!mr) return false;
  const path = (mr.project_path || '').toLowerCase().replace(/\\/g, '/');
  if (path === 'flex-platform' || path.endsWith('/flex-platform')) return true;
  const url = (mr.web_url || '').toLowerCase();
  return /\/flex-platform\/(?:-\/)?merge_requests\//.test(url);
}

/**
 * Retorna o nome do repositório/projeto ao qual o MR pertence.
 */
export function getMRProjectName(mr: Partial<GitLabMR>): string {
  if (mr.project_path) {
    const parts = mr.project_path.split('/');
    const repo = parts[parts.length - 1];
    if (repo) return repo;
  }

  if (mr.web_url) {
    // Procura por padrão gitlab URL: .../namespace/project/-/merge_requests/...
    const match = mr.web_url.match(/(?:git|gitlab)[^/]*\/(?:.+\/)?([^/]+)\/-\/merge_requests/i);
    if (match && match[1]) {
      return match[1];
    }

    // Fallback: tenta pegar a parte antes de /-/merge_requests
    const parts = mr.web_url.split('/-/merge_requests')[0]?.split('/') || [];
    if (parts.length > 0 && parts[parts.length - 1]) {
      return parts[parts.length - 1];
    }
  }

  return 'Projeto';
}

/**
 * Retorna se o MR pertence a um repositório front-end ou não.
 */
export function isFrontendMR(mr: Partial<GitLabMR>): boolean {
  const projectName = getMRProjectName(mr);

  if (projectName && projectName !== 'Projeto') {
    const lower = projectName.toLowerCase();
    if (
      lower.endsWith('-front-end') ||
      lower.endsWith('-frontend') ||
      lower.includes('front-end') ||
      lower.includes('frontend') ||
      lower.includes('cr-web')
    ) {
      return true;
    }
    // Se o nome do projeto existe e não contém front-end/frontend/cr-web, é um projeto não-front-end
    return false;
  }

  // Fallback caso o projeto seja genérico: verifica web_url e title
  const urlOrTitle = ((mr.web_url || '') + ' ' + (mr.title || '')).toLowerCase();
  if (urlOrTitle.includes('front-end') || urlOrTitle.includes('frontend') || urlOrTitle.includes('cr-web')) {
    return true;
  }

  // Se não foi identificado como front-end, consideramos não-front-end (ex: flex-case genérico ou backend)
  return false;
}
