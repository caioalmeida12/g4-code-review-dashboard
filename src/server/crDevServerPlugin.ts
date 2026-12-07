import type { PluginOption } from 'vite';
import fs from 'fs';
import path from 'path';
import https from 'https';
import { appendCrAction, buildCrActionResponse } from './crActionStore.js';
import type { CrActionFilters, CrActionInput, CrActionType } from '../types/crAction.js';
import {
  normalizeClickUpAttachments as normalizeClickUpAttachmentsShared,
  normalizeClickUpComments as normalizeClickUpCommentsShared,
  type ClickUpAttachmentAuthz,
} from '../utils/clickupComments.js';
import { buildAppChangeStats } from '../utils/monorepoAppStats.js';
import { allowedTargetsFromRules } from '../utils/branchMapMatch.js';
import {
  classifyJobTraceInfraError,
  classifyPipelineHealth,
  pipelineCountsAsSuccess,
} from '../utils/pipelineJobPolicy.js';
import {
  isBranchMapRule,
  loadBranchMap,
  resetBranchMap,
  saveBranchMap,
} from './branchMapStore.js';
import { isProofAttestedCommentText } from '../utils/proofAttestation.js';

/** Espelho de taskChangeSize — autocontido para o tsconfig nodenext do Vite. */
export function getDiffLineChangeSize(stats: {
  additions?: number | null;
  deletions?: number | null;
} | null | undefined): number {
  if (!stats) return 0;
  const additions = Number(stats.additions) || 0;
  const deletions = Number(stats.deletions) || 0;
  return Math.max(0, additions) + Math.max(0, deletions);
}

/** Helpers de merge (modelo novo) — autocontidos para o tsconfig nodenext do Vite. */

const PROTECTED_BRANCHES = ['main', 'develop', 'pre-release', 'release', 'lts', 'legacy'];

/** Lê o mapa persistido. Sem arquivo, vale o default de 02/12/2026. */
function allowedTargetsLocal(title: string): string[] | null {
  return allowedTargetsFromRules(title, loadBranchMap().rules);
}

/** Espelho de baseClassification.isRevertMr — título `revert:` ou segmento `revert` na source. */
function isRevertMrLocal(mrTitle: string, sourceBranch: string): boolean {
  if (/^revert\b/i.test((mrTitle || '').trim())) return true;
  return /(^|[/-])revert([/-]|$)/i.test((sourceBranch || '').trim());
}

function isBaseOkLocal(
  title: string,
  targetBranch: string,
  sourceBranch = '',
  mrTitle = '',
): boolean {
  const target = (targetBranch || '').trim();
  if (target === 'develop' && isRevertMrLocal(mrTitle, sourceBranch)) return true;
  const allowed = allowedTargetsLocal(title);
  if (!allowed) return true;
  return allowed.includes(target);
}

function isProtectedLocal(branch: string): boolean {
  return PROTECTED_BRANCHES.includes((branch || '').trim().toLowerCase());
}

/**
 * Squash se source for feature/bugfix (não-protected).
 * Sem squash se source for protected (inclui protected→protected).
 */
function shouldSquashLocal(source: string, target: string): boolean {
  const sourceProtected = isProtectedLocal(source);
  const targetProtected = isProtectedLocal(target);
  if (sourceProtected && targetProtected) return false;
  if (sourceProtected) return false;
  return true;
}

function isSyncedLocal(mr: {
  has_conflicts?: boolean;
  merge_status?: string;
  detailed_merge_status?: string;
  diverged_commits_count?: number;
}): boolean {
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

export function countUnresolvedDiscussions(discussions: unknown): number {
  if (!Array.isArray(discussions)) return 0;
  let count = 0;
  for (const disc of discussions) {
    const notes = (disc as { notes?: Array<{ resolvable?: boolean; resolved?: boolean }> })?.notes || [];
    for (const note of notes) {
      if (note.resolvable === true && note.resolved !== true) count += 1;
    }
  }
  return count;
}

export function buildMrEnrichmentFields(
  mrDetails: {
    has_conflicts?: boolean;
    merge_status?: string;
    detailed_merge_status?: string;
    diverged_commits_count?: number;
  } | null,
  discussions?: unknown,
): {
  diverged_commits_count: number;
  synced: boolean;
  unresolved_discussions_count: number;
  discussions_resolved: boolean;
} {
  const diverged = Number(mrDetails?.diverged_commits_count || 0);
  const unresolved = countUnresolvedDiscussions(discussions);
  const synced = isSyncedLocal({
    has_conflicts: mrDetails?.has_conflicts,
    merge_status: mrDetails?.merge_status,
    detailed_merge_status: mrDetails?.detailed_merge_status,
    diverged_commits_count: diverged,
  });
  return {
    diverged_commits_count: diverged,
    synced,
    unresolved_discussions_count: unresolved,
    discussions_resolved: unresolved === 0,
  };
}

const PROOF_ATTESTATION_REASON = 'Prova de comportamento não atestada';

/** Markdown leve → ops ClickUp (espelha src/utils/clickupCommentFormat.ts). */
function markdownLiteToClickUpOpsLocal(
  input: string,
): Array<{ text: string; attributes: Record<string, unknown> }> {
  const source = input || '';
  const ops: Array<{ text: string; attributes: Record<string, unknown> }> = [];
  const tokenRe = /(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`|\n)/g;
  let last = 0;
  const pushPlain = (text: string) => {
    if (!text) return;
    ops.push({ text, attributes: {} });
  };
  for (const match of source.matchAll(tokenRe)) {
    const idx = match.index ?? 0;
    if (idx > last) pushPlain(source.slice(last, idx));
    const token = match[0];
    if (token === '\n') {
      ops.push({ text: '\n', attributes: {} });
    } else if (token.startsWith('**') && token.endsWith('**')) {
      ops.push({ text: token.slice(2, -2), attributes: { bold: true } });
    } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
      ops.push({ text: token.slice(1, -1), attributes: { italic: true } });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      ops.push({ text: token.slice(1, -1), attributes: { code: true } });
    } else {
      pushPlain(token);
    }
    last = idx + token.length;
  }
  if (last < source.length) pushPlain(source.slice(last));
  if (ops.length === 0) pushPlain(source || ' ');
  return ops;
}

function normalizeClickUpAttachmentsLocal(payload: unknown): ClickUpAttachmentAuthz[] {
  return normalizeClickUpAttachmentsShared(payload);
}

function normalizeClickUpCommentsLocal(
  payload: unknown,
  attachments: ClickUpAttachmentAuthz[] = [],
) {
  return normalizeClickUpCommentsShared(payload, attachments);
}

export interface MergeGateServerInput {
  taskTags?: Array<string | { name?: string }>;
  taskTitle?: string;
  targetBranch?: string;
  sourceBranch?: string;
  /** Título do MR — revert para `develop` não é base errada. */
  mrTitle?: string;
  pipelineStatus?: string;
  synced?: boolean;
  discussionsResolved?: boolean;
  /** Ausente ou false bloqueia merge (atestado humano da prova na task). */
  proofAttested?: boolean;
  /** Path do projeto GitLab — flex-platform sempre pode mergear (mesmo com tags FE/BE). */
  projectPath?: string;
}

function isFlexPlatformPathLocal(path: string | null | undefined): boolean {
  const p = String(path || '')
    .toLowerCase()
    .replace(/\\/g, '/');
  return p === 'flex-platform' || p.endsWith('/flex-platform');
}

export function validateNewModelMergeGates(input: MergeGateServerInput): {
  ok: boolean;
  error?: string;
  squash: boolean;
} {
  const squash = shouldSquashLocal(input.sourceBranch || '', input.targetBranch || '');
  const flexPlatform = isFlexPlatformPathLocal(input.projectPath);
  // Ownership: só o flex-platform é mergeado pelo CR. Repos separados / branches
  // antigas: aprovar e avançar Homolog QA (QA mergeia).
  if (!flexPlatform) {
    return {
      ok: false,
      error: 'Repos separados: só aprovar; QA mergeia',
      squash,
    };
  }
  if (input.discussionsResolved === false) {
    return { ok: false, error: 'Discussions da MR não resolvidas', squash };
  }
  if ((input.pipelineStatus || '').toLowerCase() !== 'success') {
    return { ok: false, error: 'Pipeline não está verde', squash };
  }
  if (input.synced === false) {
    return { ok: false, error: 'MR não sincronizada à base-alvo', squash };
  }
  if (
    input.taskTitle &&
    !isBaseOkLocal(
      input.taskTitle,
      input.targetBranch || '',
      input.sourceBranch || '',
      input.mrTitle || '',
    )
  ) {
    return { ok: false, error: 'Base do MR incorreta para a task', squash };
  }
  if (input.proofAttested !== true) {
    return { ok: false, error: PROOF_ATTESTATION_REASON, squash };
  }
  return { ok: true, squash };
}

function loadMcpEnv(): Record<string, string> {
  const possiblePaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '.env.local'),
    process.env.ENV_FILE_PATH,
    '/opt/g4/mcp/.env',
  ].filter(Boolean) as string[];

  const env: Record<string, string> = {};
  for (const envPath of possiblePaths) {
    if (envPath && fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
      content.split(/\r?\n/).forEach((line) => {
        if (line.trim().startsWith('#') || !line.includes('=')) return;
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)$/);
        if (match) {
          let value = match[2].trim();
          if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
          else if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
          if (!env[match[1]]) {
            env[match[1]] = value;
          }
        }
      });
    }
  }
  return env;
}

const env = loadMcpEnv();

function getGitLabToken(): string {
  if (process.env.GITLAB_TOKEN) return process.env.GITLAB_TOKEN;
  if (env.GITLAB_TOKEN) return env.GITLAB_TOKEN;
  const tokenPath = path.join(process.env.HOME || '/home/caio', '.gitlab-token');
  if (fs.existsSync(tokenPath)) {
    return fs.readFileSync(tokenPath, 'utf-8').trim();
  }
  return '';
}

function getClickUpListId(): string {
  return process.env.CLICKUP_LIST_ID || env.CLICKUP_LIST_ID || '';
}

const CLICKUP_API_TOKEN = process.env.CLICKUP_API_TOKEN || env.CLICKUP_API_TOKEN || '';
const GITLAB_TOKEN = getGitLabToken();
const GITLAB_BASE_URL = process.env.GITLAB_BASE_URL || env.GITLAB_BASE_URL || process.env.VITE_GITLAB_BASE_URL || 'https://gitlab.com';
const DEFAULT_PROJECT_PATH = process.env.DEFAULT_PROJECT_PATH || env.DEFAULT_PROJECT_PATH || '';

export const FRONTEND_REPO_PATTERN = /[a-zA-Z0-9_-]+-front-end/i;
/** Não atravessa espaços — evita colar pipeline URL + " MR: " + merge_requests na mesma linha. */
export const FRONTEND_MR_PATTERN =
  /(?:https?:\/\/)?(?:[a-zA-Z0-9-]+\.[a-zA-Z0-9.-]+|gitlab|git)(?::\d+)?\/(?:[^\s?#]+?\/)?([a-zA-Z0-9_-]+)\/(?:-\/)?merge_requests\/(\d+)/gi;

export function normalizeGitlabScanText(text: string): string {
  return text.replace(/\\\/|\\u002f/gi, '/').replace(/%20/gi, ' ');
}

/** Remove lixo tipo `/-/pipelines/...` ou espaços colados no project path. */
export function sanitizeGitlabProjectPath(projectPath: string): string {
  const cleaned = (projectPath || '').split(/\s+/)[0] || '';
  return cleaned.split('/-/')[0] || cleaned;
}

export function isFrontendRepo(repoName: string): boolean {
  if (!repoName) return false;
  const name = repoName.toLowerCase();
  return name.endsWith('-front-end') || name.includes('front-end') || name.includes('frontend');
}

export function parseProjectAndIid(url: string | any): { projectPath: string; repo: string; mrIid: string } | null {
  if (!url) return null;

  const defaultGroup = process.env.GITLAB_DEFAULT_GROUP || env.GITLAB_DEFAULT_GROUP || 'desenvolvimento';
  const groupPrefix = defaultGroup ? `${defaultGroup}/` : '';

  if (typeof url === 'object' && url.id && (url.repo || url.projectPath)) {
    const rawPath = url.projectPath || (url.repo?.includes('/') ? url.repo : `${groupPrefix}${url.repo}`);
    const projectPath = sanitizeGitlabProjectPath(rawPath);
    const repo = url.repo || projectPath.split('/').pop() || '';
    return { projectPath, repo, mrIid: String(url.id) };
  }

  const str = normalizeGitlabScanText(String(url));
  const match = str.match(
    /(?:[a-zA-Z0-9-]+\.[a-zA-Z0-9.-]+|gitlab|git)(?::\d+)?\/([^\s?#]+?\/([^/]+))\/(?:-\/)?merge_requests\/(\d+)/i,
  );
  if (match) {
    const projectPath = sanitizeGitlabProjectPath(match[1]);
    const repo = projectPath.split('/').pop() || match[2];
    return {
      projectPath,
      repo,
      mrIid: match[3],
    };
  }

  const fallback = str.match(/([a-zA-Z0-9_-]+)[^\d]*(\d+)/i);
  if (fallback) {
    const repo = fallback[1];
    const projectPath = repo.includes('/') ? repo : `${groupPrefix}${repo}`;
    return {
      projectPath: sanitizeGitlabProjectPath(projectPath),
      repo: repo.split('/').pop() || repo,
      mrIid: fallback[2],
    };
  }

  return null;
}

export function getDiffStats(changes: { changes?: any[] } | null): {
  filesCount: number;
  additions: number;
  deletions: number;
} {
  let additions = 0;
  let deletions = 0;
  if (changes && changes.changes && Array.isArray(changes.changes)) {
    changes.changes.forEach((change: any) => {
      if (change.diff) {
        const lines = change.diff.split('\n');
        lines.forEach((line: string) => {
          if (line.startsWith('+') && !line.startsWith('+++')) additions++;
          if (line.startsWith('-') && !line.startsWith('---')) deletions++;
        });
      }
    });
  }
  return {
    filesCount: changes && changes.changes ? changes.changes.length : 0,
    additions,
    deletions,
  };
}

export interface TaskScanAnalysis {
  touchesFrontend: boolean;
  touchesBackend: boolean;
  hasFrontendMR: boolean;
  isMixed: boolean;
  is100PercentFrontend: boolean;
  hasFrontEndOk: boolean;
  hasBackEndOk: boolean;
  hasConflicts?: boolean;
  hasPipelineFailure?: boolean;
  hasPipelineRunning?: boolean;
  mrs: any[];
}

/** Só `opened` conta para o CR; `closed` / `merged` / outros estados saem da UI. */
export function isOpenMergeRequestState(state: string | null | undefined): boolean {
  return String(state || '').toLowerCase() === 'opened';
}

/**
 * Descarta MR quando o GitLab confirmou closed/merged.
 * Sem detalhes (falha de API) mantém o scan — evita sumir MR aberta por timeout.
 */
export function shouldKeepScannedMr(mrDetails: { state?: string | null } | null | undefined): boolean {
  if (!mrDetails) return true;
  return isOpenMergeRequestState(mrDetails.state);
}

export type ClickUpListFailureResolution =
  | { type: 'error'; status: number; message: string };

export function resolveClickUpTasksListFailure(err: unknown): ClickUpListFailureResolution {
  const message = err instanceof Error ? err.message : String(err || 'Falha ao buscar tarefas no ClickUp');
  const isRateLimited = /ClickUp Error \(429\)|Too Many Requests|429/i.test(message);
  return {
    type: 'error',
    status: isRateLimited ? 429 : 502,
    message: isRateLimited
      ? 'ClickUp rate limit (429). Tente novamente em instantes.'
      : message,
  };
}

export function scanTaskText(text: string, analysis: { touchesFrontend: boolean; touchesBackend: boolean; mrs: any[] }): void {
  if (!text) return;
  const cleanText = normalizeGitlabScanText(text);

  if (FRONTEND_REPO_PATTERN.test(cleanText)) {
    analysis.touchesFrontend = true;
  }
  if (
    /[a-zA-Z0-9_-]+-(?:backend|back-end|service|api|ts|ami|chat|transcriptions|migrations)/i.test(cleanText) ||
    cleanText.includes('crm-service') ||
    cleanText.includes('flex-api') ||
    cleanText.includes('flex-backend')
  ) {
    analysis.touchesBackend = true;
  }

  const mrRegex = new RegExp(FRONTEND_MR_PATTERN.source, 'gi');
  let match: RegExpExecArray | null;
  while ((match = mrRegex.exec(cleanText)) !== null) {
    const repoName = match[1];
    const mrId = match[2];
    const rawUrl = match[0];
    const fullUrl = rawUrl.startsWith('http') ? rawUrl : `http://${rawUrl}`;
    if (isFrontendRepo(repoName)) {
      analysis.touchesFrontend = true;
    } else {
      analysis.touchesBackend = true;
    }
    if (!analysis.mrs.some((m) => m.id === mrId && m.repo === repoName)) {
      analysis.mrs.push({
        id: mrId,
        repo: repoName,
        url: fullUrl,
      });
    }
  }
}

export const TASK_SCAN_CACHE_TTL = 30 * 60 * 1000;
export const taskScanCache = new Map<string, { timestamp: number; analysis: TaskScanAnalysis }>();
export const mrViewedFilesStore = new Map<string, Set<string>>();

export const GITLAB_MR_CACHE_TTL = 30 * 1000;
export const gitlabMrCache = new Map<string, { timestamp: number; data: any }>();
export const gitlabMrDiffStatsCache = new Map<
  string,
  { timestamp: number; data: { filesCount: number; additions: number; deletions: number } }
>();

/**
 * Path de projeto no GitLab API exige encode (`group%2Fproject`).
 * Sem isso a API responde 404 e o scan trata como "sem detalhes" — mantém MR
 * merged/closed no contador da listagem enquanto o detalhe (que encodeia) filtra.
 */
export function buildGitlabProjectMrApiPath(projectPath: string, mrIid: string | number): string {
  return `/projects/${encodeURIComponent(projectPath)}/merge_requests/${mrIid}`;
}

export function getCachedGitLabMrDetails(projectPath: string, mrIid: string): Promise<any> {
  const cacheKey = `${projectPath}:${mrIid}`;
  const cached = gitlabMrCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < GITLAB_MR_CACHE_TTL) {
    return Promise.resolve(cached.data);
  }
  return gitlabRequest(buildGitlabProjectMrApiPath(projectPath, mrIid), 'GET', null, 2500)
    .then((data) => {
      if (data) {
        gitlabMrCache.set(cacheKey, { timestamp: Date.now(), data });
      }
      return data;
    })
    .catch(() => null);
}

/** Stats de linhas via /changes — cacheado para não martelar a listagem. */
export async function getCachedGitLabMrDiffStats(
  projectPath: string,
  mrIid: string,
): Promise<{ filesCount: number; additions: number; deletions: number }> {
  const cacheKey = `${projectPath}:${mrIid}`;
  const cached = gitlabMrDiffStatsCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < GITLAB_MR_CACHE_TTL) {
    return cached.data;
  }

  const mrChanges = await gitlabRequest(
    `${buildGitlabProjectMrApiPath(projectPath, mrIid)}/changes?access_raw_diffs=true`,
    'GET',
    null,
    3000,
  ).catch(() => null);

  const stats = getDiffStats(mrChanges);
  if (mrChanges) {
    gitlabMrDiffStatsCache.set(cacheKey, { timestamp: Date.now(), data: stats });
  }
  return stats;
}

export function invalidateGitLabMrCache(mrIid?: string | number): void {
  if (mrIid) {
    const target = String(mrIid);
    for (const key of gitlabMrCache.keys()) {
      if (key.endsWith(`:${target}`)) {
        gitlabMrCache.delete(key);
      }
    }
    for (const key of gitlabMrDiffStatsCache.keys()) {
      if (key.endsWith(`:${target}`)) {
        gitlabMrDiffStatsCache.delete(key);
      }
    }
  } else {
    gitlabMrCache.clear();
    gitlabMrDiffStatsCache.clear();
  }
}

export function findProjectPathByMrIid(mrIid: string | number): string | null {
  const targetId = String(mrIid);
  for (const { analysis } of taskScanCache.values()) {
    for (const mr of analysis.mrs) {
      const parsed = parseProjectAndIid(mr.url || mr);
      if (parsed && String(parsed.mrIid) === targetId) {
        return parsed.projectPath;
      }
    }
  }
  return null;
}

export function invalidateTaskScanCache(taskId?: string): void {
  if (taskId) {
    taskScanCache.delete(taskId);
  } else {
    taskScanCache.clear();
  }
}

async function mapConcurrently<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const i = index++;
      results[i] = await fn(items[i]);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function scanTask(task: any): Promise<TaskScanAnalysis> {
  if (!task || !task.id) {
    return {
      touchesFrontend: false,
      touchesBackend: false,
      hasFrontendMR: false,
      isMixed: false,
      is100PercentFrontend: false,
      hasFrontEndOk: false,
      hasBackEndOk: false,
      mrs: [],
    };
  }

  const cached = taskScanCache.get(task.id);
  if (cached && Date.now() - cached.timestamp < TASK_SCAN_CACHE_TTL) {
    return cached.analysis;
  }

  const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
  if (task.name) scanTaskText(task.name, analysis);
  if (task.description) scanTaskText(task.description, analysis);

  const tags = (task.tags || []).map((t: any) => (typeof t === 'string' ? t : t.name || '').toLowerCase().trim());
  const hasFrontEndOk = tags.some((t: string) => t === 'cr-front-end-ok' || t === 'cr-front-ok' || t === 'cr-frontend-ok' || t === 'front-end-ok');
  const hasBackEndOk = tags.some((t: string) => t === 'cr-back-end-ok' || t === 'cr-back-ok' || t === 'cr-backend-ok' || t === 'back-end-ok');

  if (tags.some((t: string) => t.includes('front-end') || t.includes('frontend') || t === 'fe') || hasFrontEndOk) {
    analysis.touchesFrontend = true;
  }
  if (tags.some((t: string) => t.includes('back-end') || t.includes('backend') || t === 'be') || hasBackEndOk) {
    analysis.touchesBackend = true;
  }

  let commentsFetchSuccess = false;
  try {
    const commentsRes = await clickupRequest(`/task/${task.id}/comment`, 'GET', null, 5000).catch(() => null);
    if (commentsRes) {
      commentsFetchSuccess = true;
      const comments = commentsRes?.comments || commentsRes || [];
      const commentList = Array.isArray(comments) ? comments : [];
      commentList.forEach((c: any) => {
        const textParts: string[] = [];
        if (c.comment_text) textParts.push(c.comment_text);
        if (c.text) textParts.push(c.text);
        if (Array.isArray(c.comment)) {
          c.comment.forEach((item: any) => {
            if (typeof item === 'string') {
              textParts.push(item);
            } else if (item && typeof item === 'object') {
              if (item.text) textParts.push(item.text);
              if (item.attributes) {
                if (item.attributes.link) textParts.push(item.attributes.link);
                if (item.attributes.hyperlink) textParts.push(item.attributes.hyperlink);
                if (item.attributes.url) textParts.push(item.attributes.url);
              }
            }
          });
        }
        try {
          textParts.push(JSON.stringify(c));
        } catch (_) {}

        const text = textParts.join('\n');
        if (text) scanTaskText(text, analysis);
      });
    }
  } catch (_) {}

  const hasFrontendMR = analysis.mrs.some((m) => isFrontendRepo(m.repo));

  const fullAnalysis: TaskScanAnalysis = {
    touchesFrontend: analysis.touchesFrontend,
    touchesBackend: analysis.touchesBackend,
    hasFrontendMR,
    isMixed: analysis.touchesFrontend && analysis.touchesBackend,
    is100PercentFrontend: analysis.touchesFrontend && !analysis.touchesBackend,
    hasFrontEndOk,
    hasBackEndOk,
    mrs: analysis.mrs,
  };

  if (commentsFetchSuccess) {
    taskScanCache.set(task.id, { timestamp: Date.now(), analysis: fullAnalysis });
  }
  return fullAnalysis;
}

const MAX_EXPLICIT_TASK_IDS = 30;

/** Ids pedidos na busca. A lista do ClickUp só devolve a primeira página (100). */
export function parseRequestedTaskIds(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(/[\s,]+/)) {
    const id = part.trim();
    const key = id.toLowerCase();
    if (!id || seen.has(key)) continue;
    if (!/^[a-z0-9][a-z0-9_-]{2,}$/i.test(id)) continue;
    seen.add(key);
    ids.push(id);
    if (ids.length >= MAX_EXPLICIT_TASK_IDS) break;
  }
  return ids;
}

async function fetchClickUpTasksByIds(ids: string[]): Promise<any[]> {
  if (ids.length === 0) return [];
  const fetched = await mapConcurrently(ids, 4, async (id) => {
    try {
      const task = await clickupRequest(`/task/${encodeURIComponent(id)}`, 'GET', null, 5000);
      return { task: task?.id ? task : null, error: null as unknown };
    } catch (error) {
      return { task: null, error };
    }
  });
  const tasks = fetched.map((item) => item.task).filter(Boolean);
  if (tasks.length > 0) return tasks;
  const failure = fetched.find((item) => item.error)?.error;
  if (failure) throw failure;
  return [];
}

async function enrichClickUpTasks(rawTasks: any[]): Promise<any[]> {
  const taskScanResults = await mapConcurrently(rawTasks, 4, async (t: any) => {
    const analysis = await scanTask(t);
    return { task: t, analysis };
  });

  const processedTasks = await mapConcurrently(taskScanResults, 6, async (item) => {
    const { task: t, analysis } = item;

    let hasConflicts = false;
    let hasPipelineFailure = false;
    let hasPipelineWarning = false;
    let hasPipelineRunning = false;
    const openMrs: any[] = [];
    const mrAuthors = new Set<string>();
    let changeSize = 0;
    let filesChanged = 0;

    if (analysis.mrs && analysis.mrs.length > 0) {
      await Promise.all(
        analysis.mrs.map(async (mr: any) => {
          const parsed = parseProjectAndIid(mr.url || mr);
          if (!parsed) return;
          const rawProjectPath = parsed.projectPath || `desenvolvimento/${mr.repo}`;
          const mrDetails = await getCachedGitLabMrDetails(rawProjectPath, parsed.mrIid);

          if (!shouldKeepScannedMr(mrDetails)) {
            return;
          }

          openMrs.push(mr);
          const diffStats = await getCachedGitLabMrDiffStats(rawProjectPath, parsed.mrIid);
          changeSize += getDiffLineChangeSize(diffStats);
          filesChanged += Number(diffStats.filesCount) || 0;

          if (mrDetails) {
            const isConflict =
              mrDetails.has_conflicts ??
              (mrDetails.merge_status === 'cannot_be_merged' || mrDetails.detailed_merge_status === 'conflict');
            if (isConflict) {
              hasConflicts = true;
            }

            const pipeStatus = mrDetails.head_pipeline?.status || mrDetails.pipeline?.status;
            if (pipeStatus === 'failed') {
              const pipelineId = mrDetails.head_pipeline?.id || mrDetails.pipeline?.id;
              const jobs = pipelineId
                ? await fetchPipelineJobSummaries(rawProjectPath, pipelineId)
                : [];
              const health = classifyPipelineHealth(pipeStatus, jobs);
              if (health === 'warning') hasPipelineWarning = true;
              else hasPipelineFailure = true;
            } else if (pipeStatus === 'running' || pipeStatus === 'pending') {
              hasPipelineRunning = true;
            }

            const authorName = mrDetails.author?.name || mrDetails.author?.username;
            if (authorName) mrAuthors.add(authorName);
          }
        }),
      );
    }

    return {
      id: t.id,
      custom_id: t.custom_id || null,
      name: t.name || 'Sem título',
      description: t.description || '',
      status: {
        status: t.status?.status || 'code review',
        color: t.status?.color || '#334155',
      },
      tags: (t.tags || []).map((tag: any) => ({
        name: tag.name,
        tag_bg: tag.tag_bg || '#334155',
        tag_fg: tag.tag_fg || '#ffffff',
      })),
      creator: {
        username: t.creator?.username || t.creator?.email || 'Sistema',
      },
      mr_urls: openMrs.map((m: any) => m.url),
      url: t.url,
      touches_frontend: analysis.touchesFrontend,
      touches_backend: analysis.touchesBackend,
      is_mixed: analysis.isMixed,
      has_front_ok: analysis.hasFrontEndOk,
      has_back_ok: analysis.hasBackEndOk,
      has_conflicts: hasConflicts,
      has_pipeline_failure: hasPipelineFailure,
      has_pipeline_warning: hasPipelineWarning,
      has_pipeline_running: hasPipelineRunning,
      change_size: changeSize > 0 ? changeSize : undefined,
      files_changed: filesChanged > 0 ? filesChanged : undefined,
      mr_authors: mrAuthors.size > 0 ? Array.from(mrAuthors) : undefined,
    };
  });

  return processedTasks.filter(Boolean);
}

export const CLICKUP_STATUS_MAP: Record<string, string> = {
  qa: 'em homologação qa',
  aprovado: 'finalizadas',
  concluido: 'finalizadas',
  concluído: 'finalizadas',
  'em correção': 'pendência/correção',
  correcao: 'pendência/correção',
  correção: 'pendência/correção',
  'code-review': 'code review',
  'code review': 'code review',
};

export async function resolveClickUpStatus(taskId: string, requestedStatus: string): Promise<string> {
  const norm = (requestedStatus || '').toLowerCase().trim();
  if (CLICKUP_STATUS_MAP[norm]) {
    return CLICKUP_STATUS_MAP[norm];
  }

  try {
    const taskDetail = await clickupRequest(`/task/${taskId}`, 'GET', null, 3000);
    if (taskDetail?.list?.id) {
      const listDetail = await clickupRequest(`/list/${taskDetail.list.id}`, 'GET', null, 3000);
      const statuses: any[] = listDetail?.statuses || [];
      const match = statuses.find((s: any) => {
        const sName = (s.status || '').toLowerCase().trim();
        return (
          sName === norm ||
          (norm === 'qa' && (sName.includes('qa') || sName.includes('homologação'))) ||
          ((norm === 'aprovado' || norm === 'concluido') && (sName.includes('finalizada') || sName.includes('concluí'))) ||
          ((norm.includes('correção') || norm.includes('correcao')) && (sName.includes('correção') || sName.includes('correcao')))
        );
      });
      if (match?.status) return match.status;
    }
  } catch (_) {}

  return requestedStatus;
}

/** Extrai textos legíveis de um payload GET /task/:id/comment do ClickUp. */
export function extractClickUpCommentTexts(commentsRes: unknown): string[] {
  const comments = (commentsRes as { comments?: unknown })?.comments ?? commentsRes ?? [];
  const commentList = Array.isArray(comments) ? comments : [];
  const texts: string[] = [];
  for (const c of commentList) {
    if (!c || typeof c !== 'object') continue;
    const row = c as Record<string, unknown>;
    if (typeof row.comment_text === 'string') texts.push(row.comment_text);
    if (typeof row.text === 'string') texts.push(row.text);
    if (Array.isArray(row.comment)) {
      for (const item of row.comment) {
        if (typeof item === 'string') {
          texts.push(item);
        } else if (item && typeof item === 'object' && typeof (item as { text?: string }).text === 'string') {
          texts.push((item as { text: string }).text);
        }
      }
    }
  }
  return texts;
}

/** Checagem pura sobre resposta já carregada (testável sem rede). */
export function clickUpCommentsResponseHasProofAttestation(commentsRes: unknown): boolean {
  return extractClickUpCommentTexts(commentsRes).some((t) => isProofAttestedCommentText(t));
}

export async function hasClickUpProofAttestedComment(taskId: string): Promise<boolean> {
  try {
    const commentsRes = await clickupRequest(`/task/${taskId}/comment`, 'GET', null, 5000);
    return clickUpCommentsResponseHasProofAttestation(commentsRes);
  } catch {
    return false;
  }
}

function clickupRequest(
  apiPath: string,
  method: string = 'GET',
  body: any = null,
  timeoutMs: number = 5000
): Promise<any> {
  const startTime = Date.now();
  const url = new URL(`https://api.clickup.com/api/v2${apiPath}`);
  console.log(`\x1b[35m[OUTGOING CLICKUP REQUEST]\x1b[0m ${method} ${url.toString()}`);
  if (body) {
    console.log(`\x1b[90mBody: ${JSON.stringify(body)}\x1b[0m`);
  }

  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method,
        headers: {
          Authorization: CLICKUP_API_TOKEN,
          'Content-Type': 'application/json',
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          const duration = Date.now() - startTime;
          const status = res.statusCode || 0;
          const statusColor = status >= 200 && status < 300 ? '\x1b[32m' : '\x1b[31m';
          console.log(
            `\x1b[35m[OUTGOING CLICKUP RESPONSE]\x1b[0m ${method} ${apiPath} -> ${statusColor}${status}\x1b[0m (${duration}ms)`
          );
          if (status < 200 || status >= 300) {
            let snippet = data;
            if (snippet.length > 300) snippet = snippet.slice(0, 300) + '... (truncated)';
            console.log(`\x1b[90mPayload: ${snippet}\x1b[0m`);
          }

          if (status >= 200 && status < 300) {
            try {
              resolve(data ? JSON.parse(data) : {});
            } catch (e) {
              resolve(data);
            }
          } else {
            reject(new Error(`ClickUp Error (${status}): ${data}`));
          }
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      const err = new Error(`Timeout (${timeoutMs}ms) na chamada ClickUp: ${apiPath}`);
      console.log(`\x1b[31m[OUTGOING CLICKUP TIMEOUT]\x1b[0m ${method} ${apiPath} (${Date.now() - startTime}ms)`);
      req.destroy(err);
    });

    req.on('error', (err) => {
      console.log(`\x1b[31m[OUTGOING CLICKUP ERROR]\x1b[0m ${method} ${apiPath} -> ${err.message} (${Date.now() - startTime}ms)`);
      reject(err);
    });

    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function readRequestBody(req: any): Promise<string> {
  if (req._rawBody !== undefined) {
    return Promise.resolve(req._rawBody);
  }
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk: any) => (body += chunk));
    req.on('end', () => {
      req._rawBody = body;
      resolve(body);
    });
    req.on('error', () => {
      req._rawBody = '';
      resolve('');
    });
  });
}

function gitlabRequest(
  apiPath: string,
  method: string = 'GET',
  body: any = null,
  timeoutMs: number = 5000
): Promise<any> {
  const startTime = Date.now();
  const url = new URL(`${GITLAB_BASE_URL}/api/v4${apiPath}`);
  console.log(`\x1b[35m[OUTGOING GITLAB REQUEST]\x1b[0m ${method} ${url.toString()}`);
  if (body) {
    console.log(`\x1b[90mBody: ${JSON.stringify(body)}\x1b[0m`);
  }

  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method,
        headers: {
          'PRIVATE-TOKEN': GITLAB_TOKEN,
          'Content-Type': 'application/json',
        },
        rejectUnauthorized: false,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          const duration = Date.now() - startTime;
          const status = res.statusCode || 0;
          const statusColor = status >= 200 && status < 300 ? '\x1b[32m' : '\x1b[31m';
          console.log(
            `\x1b[35m[OUTGOING GITLAB RESPONSE]\x1b[0m ${method} ${apiPath} -> ${statusColor}${status}\x1b[0m (${duration}ms)`
          );
          if (status < 200 || status >= 300) {
            let snippet = data;
            if (snippet.length > 300) snippet = snippet.slice(0, 300) + '... (truncated)';
            console.log(`\x1b[90mPayload: ${snippet}\x1b[0m`);
          }

          if (status >= 200 && status < 300) {
            try {
              resolve(data ? JSON.parse(data) : {});
            } catch (e) {
              resolve(data);
            }
          } else {
            reject(new Error(`GitLab Error (${status}): ${data}`));
          }
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      const err = new Error(`Timeout (${timeoutMs}ms) na chamada GitLab: ${apiPath}`);
      console.log(`\x1b[31m[OUTGOING GITLAB TIMEOUT]\x1b[0m ${method} ${apiPath} (${Date.now() - startTime}ms)`);
      req.destroy(err);
    });

    req.on('error', (err) => {
      console.log(`\x1b[31m[OUTGOING GITLAB ERROR]\x1b[0m ${method} ${apiPath} -> ${err.message} (${Date.now() - startTime}ms)`);
      reject(err);
    });

    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function fetchPipelineJobSummaries(
  projectPath: string,
  pipelineId: string | number,
): Promise<Array<{ name?: string; status?: string }>> {
  try {
    const jobs = await gitlabRequest(
      `/projects/${encodeURIComponent(projectPath)}/pipelines/${pipelineId}/jobs`,
      'GET',
      null,
      3000,
    );
    if (!Array.isArray(jobs)) return [];
    return jobs.map((job: { name?: string; status?: string }) => ({
      name: job?.name,
      status: job?.status,
    }));
  } catch {
    return [];
  }
}

export function crDevServerPlugin(): PluginOption {
  return {
    name: 'cr-dev-server-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();

        const startTime = Date.now();
        const method = req.method || 'GET';
        const reqUrl = new URL(req.url, 'http://localhost');
        const pathname = reqUrl.pathname;

        let rawBody = '';
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
          rawBody = await readRequestBody(req);
        }

        const host = req.headers.host || 'localhost:5173';
        const fullUrl = `http://${host}${req.url}`;

        let curlCmd = `curl '${fullUrl}' \\\n  -X '${method}'`;
        for (const [key, value] of Object.entries(req.headers)) {
          if (value && key !== 'host') {
            const valStr = Array.isArray(value) ? value.join(', ') : value;
            curlCmd += ` \\\n  -H '${key}: ${valStr}'`;
          }
        }
        if (rawBody) {
          curlCmd += ` \\\n  --data-raw '${rawBody}'`;
        }

        console.log(`\n\x1b[36m🌐 [API PROXY REQUEST]\x1b[0m ${method} ${req.url}`);
        console.log(`\x1b[90m${curlCmd}\x1b[0m`);

        const originalEnd = res.end;
        res.end = function (...args: any[]) {
          const duration = Date.now() - startTime;
          const status = res.statusCode || 200;
          const statusColor = status >= 400 ? '\x1b[31m' : '\x1b[32m';
          console.log(`\x1b[36m✅ [API PROXY RESPONSE]\x1b[0m ${method} ${req.url} -> ${statusColor}${status}\x1b[0m (${duration}ms)\n`);
          return (originalEnd as any).apply(res, args);
        };

        try {
          // 0. Histórico de ações do próprio CR Web
          if (pathname === '/api/cr-actions' || pathname === '/api/activity') {
            if (req.method === 'GET') {
              const filters: CrActionFilters = {
                days: Number(reqUrl.searchParams.get('days') || 7),
                action: (reqUrl.searchParams.get('action') || '') as CrActionType | '',
                q: reqUrl.searchParams.get('q') || '',
              };
              const payload = buildCrActionResponse(filters);
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify(payload));
            }

            if (req.method === 'POST') {
              let body: CrActionInput | null = null;
              try {
                body = rawBody ? (JSON.parse(rawBody) as CrActionInput) : null;
              } catch {
                body = null;
              }
              if (!body?.action) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                return res.end(JSON.stringify({ error: 'Campo action é obrigatório' }));
              }
              const entry = appendCrAction(body);
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, entry }));
            }
          }

          if (pathname === '/api/config/branch-map') {
            if (req.method === 'GET') {
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify(loadBranchMap()));
            }
            if (req.method === 'PUT') {
              let body: { rules?: unknown; sourceNote?: string } | null = null;
              try {
                body = rawBody ? (JSON.parse(rawBody) as { rules?: unknown; sourceNote?: string }) : null;
              } catch {
                body = null;
              }
              const rules = Array.isArray(body?.rules) ? body.rules : null;
              if (!rules || rules.length === 0 || !rules.every(isBranchMapRule)) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                return res.end(JSON.stringify({ error: 'rules inválidas' }));
              }
              const saved = saveBranchMap({
                rules,
                sourceNote: typeof body?.sourceNote === 'string' ? body.sourceNote : undefined,
              });
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify(saved));
            }
            if (req.method === 'DELETE') {
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify(resetBranchMap()));
            }
          }

          // 1a. Tarefas pedidas por id — a listagem só traz a primeira página (100 de ~1500).
          if (pathname === '/api/clickup/tasks/by-ids') {
            const ids = parseRequestedTaskIds(reqUrl.searchParams.get('ids'));
            try {
              const rawTasks = await fetchClickUpTasksByIds(ids);
              const processedTasks = await enrichClickUpTasks(rawTasks);
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify(processedTasks));
            } catch (err) {
              const resolution = resolveClickUpTasksListFailure(err);
              res.statusCode = resolution.status;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ error: resolution.message, tasks: [] }));
            }
          }

          // 1. ClickUp Tasks Endpoint
          if (pathname === '/api/clickup/tasks') {
            const statusParam = reqUrl.searchParams.get('status') || 'code-review';

            const statusMap: Record<string, string> = {
              'code-review': 'code review',
              qa: 'qa',
              correcao: 'em correção',
              aprovado: 'aprovado',
            };

            const targetStatus = statusMap[statusParam] || statusParam;
            let clickupPath = `/list/${getClickUpListId()}/task?subtasks=true&include_closed=false`;
            if (targetStatus !== 'all') {
              clickupPath += `&statuses[]=${encodeURIComponent(targetStatus)}`;
            }

            let clickupData: any = {};
            try {
              clickupData = await clickupRequest(clickupPath, 'GET', null, 6000);
            } catch (err) {
              const resolution = resolveClickUpTasksListFailure(err);
              res.statusCode = resolution.status;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ error: resolution.message, tasks: [] }));
            }
            const rawTasks = clickupData.tasks || [];
            const filteredTasks = await enrichClickUpTasks(rawTasks);

            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(filteredTasks));
          }

          // 2. GitLab MR List Endpoint (com detecção precisa via parseProjectAndIid e diffStats)
          if (pathname.match(/^\/api\/gitlab\/tasks\/[^/]+\/mrs$/)) {
            const taskId = pathname.split('/')[4];
            let taskDetail: any = null;
            try {
              taskDetail = await clickupRequest(`/task/${taskId}`, 'GET', null, 3000);
            } catch (_) {}

            const analysis = await scanTask(taskDetail || { id: taskId });
            const mrs = [];

            for (const mr of analysis.mrs) {
              const parsed = parseProjectAndIid(mr.url || mr);
              const rawProjectPath = parsed?.projectPath || `desenvolvimento/${mr.repo}`;
              const projectPath = encodeURIComponent(rawProjectPath);
              const mrIid = parsed?.mrIid || mr.id;

              let mrDetails: any = null;
              let mrChanges: any = null;
              try {
                [mrDetails, mrChanges] = await Promise.all([
                  gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}`, 'GET', null, 3000).catch(() => null),
                  gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}/changes?access_raw_diffs=true`, 'GET', null, 3000).catch(() => null),
                ]);
              } catch (_) {}

              if (!shouldKeepScannedMr(mrDetails)) {
                continue;
              }

              const diffStats = getDiffStats(mrChanges);
              const rawPipeline = mrDetails?.head_pipeline || mrDetails?.pipeline;
              let pipelineJobs:
                | Array<{ id: number; name: string; stage: string; status: string; web_url?: string }>
                | undefined;
              if ((rawPipeline?.status || '').toLowerCase() === 'failed' && rawPipeline?.id) {
                const rawJobs = await gitlabRequest(
                  `/projects/${projectPath}/pipelines/${rawPipeline.id}/jobs`,
                  'GET',
                  null,
                  3000,
                ).catch(() => []);
                if (Array.isArray(rawJobs)) {
                  pipelineJobs = rawJobs.map((job: any) => ({
                    id: job.id,
                    name: job.name,
                    stage: job.stage,
                    status: job.status,
                    web_url: job.web_url,
                  }));
                }
              }
              const pipelineData = rawPipeline
                ? {
                    id: rawPipeline.id,
                    status: rawPipeline.status,
                    web_url: rawPipeline.web_url,
                    jobs: pipelineJobs,
                  }
                : undefined;

              const hasConflicts =
                mrDetails?.has_conflicts ??
                (mrDetails?.merge_status === 'cannot_be_merged' || mrDetails?.detailed_merge_status === 'conflict' || false);

              let discussions: unknown = [];
              try {
                discussions = await gitlabRequest(
                  `/projects/${projectPath}/merge_requests/${mrIid}/discussions`,
                  'GET',
                  null,
                  3000,
                );
              } catch (_) {}

              const enrichment = buildMrEnrichmentFields(mrDetails, discussions);

              mrs.push({
                id: Number(mrIid),
                iid: Number(mrIid),
                project_path: rawProjectPath,
                title: mrDetails?.title || `MR #${mrIid} [${mr.repo || parsed?.repo || 'repo'}]`,
                state: mrDetails?.state || 'opened',
                source_branch: mrDetails?.source_branch || '',
                target_branch: mrDetails?.target_branch || '',
                web_url: mrDetails?.web_url || mr.url,
                pipeline_status: rawPipeline?.status || null,
                pipeline: pipelineData,
                has_conflicts: Boolean(hasConflicts),
                merge_status: mrDetails?.merge_status || (hasConflicts ? 'cannot_be_merged' : 'can_be_merged'),
                detailed_merge_status: mrDetails?.detailed_merge_status || (hasConflicts ? 'conflict' : 'mergeable'),
                diverged_commits_count: enrichment.diverged_commits_count,
                synced: enrichment.synced,
                unresolved_discussions_count: enrichment.unresolved_discussions_count,
                discussions_resolved: enrichment.discussions_resolved,
                diff_stats: {
                  additions: diffStats.additions,
                  deletions: diffStats.deletions,
                  files_changed: diffStats.filesCount,
                },
              });
            }

            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(mrs));
          }

          // 3. GitLab MR Diffs Endpoint
          if (pathname.match(/^\/api\/gitlab\/mrs\/\d+\/diffs$/)) {
            const mrIid = pathname.split('/')[4];
            let projectPathParam = reqUrl.searchParams.get('projectPath');
            if (!projectPathParam) {
              projectPathParam = findProjectPathByMrIid(mrIid) || DEFAULT_PROJECT_PATH;
            }
            const defaultProjectPath = encodeURIComponent(projectPathParam);
            let changesData: any = null;
            try {
              changesData = await gitlabRequest(
                `/projects/${defaultProjectPath}/merge_requests/${mrIid}/changes?access_raw_diffs=true`,
                'GET',
                null,
                4000
              );
            } catch (_) {}

            const diffs = (changesData?.changes || []).map((c: any) => ({
              old_path: c.old_path,
              new_path: c.new_path,
              diff: c.diff,
              new_file: c.new_file,
              renamed_file: c.renamed_file,
              deleted_file: c.deleted_file,
            }));

            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(diffs));
          }

          // 3.0. Breakdown de mudanças por app (monorepo / projeto)
          if (req.method === 'GET' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/app-stats$/)) {
            const mrIid = pathname.split('/')[4];
            let projectPathParam = reqUrl.searchParams.get('projectPath');
            if (!projectPathParam) {
              projectPathParam = findProjectPathByMrIid(mrIid) || DEFAULT_PROJECT_PATH;
            }
            const encodedProjectPath = encodeURIComponent(projectPathParam);
            let changesData: any = null;
            try {
              changesData = await gitlabRequest(
                `/projects/${encodedProjectPath}/merge_requests/${mrIid}/changes?access_raw_diffs=true`,
                'GET',
                null,
                4000,
              );
            } catch (_) {}

            const diffs = (changesData?.changes || []).map((c: any) => ({
              old_path: c.old_path,
              new_path: c.new_path,
              diff: c.diff,
            }));
            const apps = buildAppChangeStats(diffs, { projectPath: projectPathParam });
            const totals = apps.reduce(
              (acc, row) => {
                acc.files += row.files;
                acc.additions += row.additions;
                acc.deletions += row.deletions;
                return acc;
              },
              { files: 0, additions: 0, deletions: 0 },
            );

            res.setHeader('Content-Type', 'application/json');
            return res.end(
              JSON.stringify({
                mrIid: Number(mrIid),
                projectPath: projectPathParam,
                apps,
                totals,
              }),
            );
          }

          // 3.1b. GitLab Job Trace Diagnosis Endpoint (detecta falhas de infra/CI vs código)
          if (req.method === 'GET' && pathname.match(/^\/api\/gitlab\/jobs\/\d+\/trace$/)) {
            const jobId = pathname.split('/')[4];
            const projectPathParam = reqUrl.searchParams.get('projectPath') || DEFAULT_PROJECT_PATH;
            const jobName = reqUrl.searchParams.get('jobName') || undefined;
            const projectPath = encodeURIComponent(projectPathParam);

            try {
              const rawTrace = await gitlabRequest(
                `/projects/${projectPath}/jobs/${jobId}/trace`,
                'GET',
                null,
                5000,
              );
              const traceText = typeof rawTrace === 'string' ? rawTrace : '';
              const tail = traceText.length > 12000 ? traceText.slice(-12000) : traceText;
              const diagnosis = classifyJobTraceInfraError(tail, jobName);
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ jobId: Number(jobId), ...diagnosis }));
            } catch (_) {
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ jobId: Number(jobId), isInfraError: false }));
            }
          }

          // 3.1. GitLab MR Pipeline Endpoint
          if (req.method === 'GET' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/pipeline$/)) {
            const mrIid = pathname.split('/')[4];
            let projectPathParam = reqUrl.searchParams.get('projectPath');
            if (!projectPathParam) {
              projectPathParam = findProjectPathByMrIid(mrIid) || DEFAULT_PROJECT_PATH;
            }
            const projectPath = encodeURIComponent(projectPathParam);

            let mrDetails: any = null;
            let pipelineJobs: any[] = [];
            let pipelineInfo: any = null;

            try {
              mrDetails = await gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}`, 'GET', null, 4000);
            } catch (_) {}

            const pipelineId = mrDetails?.head_pipeline?.id || mrDetails?.pipeline?.id;

            if (pipelineId) {
              try {
                [pipelineInfo, pipelineJobs] = await Promise.all([
                  gitlabRequest(`/projects/${projectPath}/pipelines/${pipelineId}`, 'GET', null, 4000).catch(() => null),
                  gitlabRequest(`/projects/${projectPath}/pipelines/${pipelineId}/jobs`, 'GET', null, 4000).catch(() => []),
                ]);
              } catch (_) {}
            }

            const formattedJobs = Array.isArray(pipelineJobs)
              ? pipelineJobs.map((j: any) => ({
                  id: j.id,
                  name: j.name,
                  stage: j.stage,
                  status: j.status,
                  web_url: j.web_url,
                  duration: j.duration,
                  started_at: j.started_at,
                  finished_at: j.finished_at,
                }))
              : [];

            const resultPipeline = {
              id: pipelineId || null,
              status: pipelineInfo?.status || mrDetails?.head_pipeline?.status || mrDetails?.pipeline?.status || (pipelineId ? 'running' : 'unknown'),
              web_url: pipelineInfo?.web_url || mrDetails?.head_pipeline?.web_url || mrDetails?.web_url || '',
              ref: pipelineInfo?.ref || mrDetails?.source_branch || '',
              sha: pipelineInfo?.sha || mrDetails?.sha || '',
              duration: pipelineInfo?.duration || (formattedJobs.length > 0 ? formattedJobs.reduce((acc: number, j: any) => acc + (j.duration || 0), 0) : undefined),
              user: pipelineInfo?.user
                ? {
                    name: pipelineInfo.user.name,
                    username: pipelineInfo.user.username,
                    avatar_url: pipelineInfo.user.avatar_url,
                  }
                : mrDetails?.author
                ? {
                    name: mrDetails.author.name,
                    username: mrDetails.author.username,
                    avatar_url: mrDetails.author.avatar_url,
                  }
                : undefined,
              jobs: formattedJobs,
            };

            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(resultPipeline));
          }

          // 3.4. GitLab MR Viewed Files Endpoints
          if (req.method === 'GET' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/viewed-files$/)) {
            const mrIid = pathname.split('/')[4];
            const projectPathParam = reqUrl.searchParams.get('projectPath') || DEFAULT_PROJECT_PATH;
            const key = `${projectPathParam}:${mrIid}`;

            const localSet = mrViewedFilesStore.get(key) || new Set<string>();

            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ viewedFiles: Array.from(localSet) }));
          }

          if (req.method === 'POST' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/viewed-files$/)) {
            const mrIid = pathname.split('/')[4];
            let bodyData: any = {};
            try {
              const rawBody = await readRequestBody(req);
              bodyData = rawBody ? JSON.parse(rawBody) : {};
            } catch (_) {}

            const filePath = bodyData.filePath;
            const viewed = bodyData.viewed !== false;
            const projectPathParam = bodyData.projectPath || reqUrl.searchParams.get('projectPath') || DEFAULT_PROJECT_PATH;
            const projectPath = encodeURIComponent(projectPathParam);
            const key = `${projectPathParam}:${mrIid}`;

            if (!mrViewedFilesStore.has(key)) {
              mrViewedFilesStore.set(key, new Set());
            }
            const set = mrViewedFilesStore.get(key)!;
            if (filePath) {
              if (viewed) {
                set.add(filePath);
              } else {
                set.delete(filePath);
              }
            }

            try {
              if (viewed) {
                await gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}/diffs/mark_file_as_reviewed`, 'POST', { file_path: filePath }, 4000);
              } else {
                await gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}/diffs/unmark_file_as_reviewed`, 'POST', { file_path: filePath }, 4000).catch(() => {
                  return gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}/diffs/unmark_file_as_reviewed`, 'DELETE', { file_path: filePath }, 4000);
                });
              }
            } catch (_) {}

            res.setHeader('Content-Type', 'application/json');
            return res.end(
              JSON.stringify({
                success: true,
                mrIid: Number(mrIid),
                filePath,
                viewed,
                viewedFiles: Array.from(set),
              })
            );
          }

          // 3.5. GitLab MR Comments & Discussions Endpoints
          if (req.method === 'GET' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/comments$/)) {
            const mrIid = pathname.split('/')[4];
            const projectPathParam = reqUrl.searchParams.get('projectPath') || DEFAULT_PROJECT_PATH;
            const projectPath = encodeURIComponent(projectPathParam);

            let discussions: any[] = [];
            try {
              discussions = await gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}/discussions`, 'GET', null, 5000);
            } catch (_) {}

            const comments: any[] = [];
            if (Array.isArray(discussions)) {
              discussions.forEach((disc: any) => {
                const notes = disc.notes || [];
                notes.forEach((noteItem: any) => {
                  if (noteItem.system) return;
                  const pos = noteItem.position;
                  const filePath = pos?.new_path || pos?.old_path || '';
                  const line = pos?.new_line || pos?.old_line || 0;

                  comments.push({
                    id: noteItem.id,
                    discussion_id: disc.id,
                    filePath,
                    oldPath: pos?.old_path || filePath,
                    newLine: typeof pos?.new_line === 'number' ? pos.new_line : null,
                    oldLine: typeof pos?.old_line === 'number' ? pos.old_line : null,
                    line,
                    note: noteItem.body,
                    author: noteItem.author?.name || noteItem.author?.username || 'Usuário',
                    created_at: noteItem.created_at,
                  });
                });
              });
            }

            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(comments));
          }

          if (req.method === 'POST' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/comments$/)) {
            const mrIid = pathname.split('/')[4];
            let bodyData: any = {};
            try {
              const rawBody = await readRequestBody(req);
              bodyData = rawBody ? JSON.parse(rawBody) : {};
            } catch (_) {}

            const projectPathParam = bodyData.projectPath || reqUrl.searchParams.get('projectPath') || DEFAULT_PROJECT_PATH;
            const projectPath = encodeURIComponent(projectPathParam);
            const filePath = bodyData.filePath || bodyData.file_path;
            const oldPath = bodyData.oldPath || bodyData.old_path || filePath;
            const newLine = typeof bodyData.newLine === 'number' ? bodyData.newLine : (typeof bodyData.line === 'number' ? bodyData.line : null);
            const oldLine = typeof bodyData.oldLine === 'number' ? bodyData.oldLine : null;
            const note = bodyData.note;

            let mrDetails: any = null;
            try {
              mrDetails = await gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}`, 'GET', null, 4000);
            } catch (_) {}

            const diffRefs = mrDetails?.diff_refs;
            const payload: any = {
              body: note,
            };

            if (diffRefs && filePath) {
              const pos: any = {
                base_sha: diffRefs.base_sha,
                start_sha: diffRefs.start_sha,
                head_sha: diffRefs.head_sha,
                position_type: 'text',
                new_path: filePath,
                old_path: oldPath,
              };
              if (typeof newLine === 'number' && !isNaN(newLine)) {
                pos.new_line = newLine;
              }
              if (typeof oldLine === 'number' && !isNaN(oldLine)) {
                pos.old_line = oldLine;
              }
              payload.position = pos;
            }

            try {
              const gitlabRes = await gitlabRequest(
                `/projects/${projectPath}/merge_requests/${mrIid}/discussions`,
                'POST',
                payload,
                6000
              );
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, discussion: gitlabRes }));
            } catch (err: any) {
              try {
                const displayLine = newLine ?? oldLine ?? 1;
                const fallbackPayload = {
                  body: `📍 **[Linha #${displayLine} em ${filePath}]**:\n${note}`,
                };
                const fallbackRes = await gitlabRequest(
                  `/projects/${projectPath}/merge_requests/${mrIid}/discussions`,
                  'POST',
                  fallbackPayload,
                  6000
                );
                res.setHeader('Content-Type', 'application/json');
                return res.end(JSON.stringify({ success: true, discussion: fallbackRes }));
              } catch (fallbackErr: any) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                return res.end(JSON.stringify({ success: false, error: fallbackErr.message }));
              }
            }
          }

          // 4. GitLab MR Approve Endpoint
          if (req.method === 'POST' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/approve$/)) {
            const mrIid = pathname.split('/')[4];
            invalidateGitLabMrCache(mrIid);
            let projectPathParam = reqUrl.searchParams.get('projectPath');
            if (!projectPathParam) {
              projectPathParam = findProjectPathByMrIid(mrIid) || DEFAULT_PROJECT_PATH;
            }
            const projectPath = encodeURIComponent(projectPathParam);
            try {
              const gitlabRes = await gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}/approve`, 'POST', null, 5000);
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ approved: true, mrIid: Number(mrIid), details: gitlabRes }));
            } catch (err: any) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(
                JSON.stringify({
                  approved: false,
                  mrIid: Number(mrIid),
                  error: err?.message || 'Falha ao aprovar MR',
                }),
              );
            }
          }

          // 4.1. GitLab MR Merge Endpoint (modelo novo)
          if (req.method === 'POST' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/merge$/)) {
            const mrIid = pathname.split('/')[4];
            invalidateGitLabMrCache(mrIid);
            let bodyData: any = {};
            try {
              const rawBody = await readRequestBody(req);
              bodyData = rawBody ? JSON.parse(rawBody) : {};
            } catch (_) {}

            let projectPathParam =
              bodyData.projectPath || reqUrl.searchParams.get('projectPath');
            if (!projectPathParam) {
              projectPathParam = findProjectPathByMrIid(mrIid) || DEFAULT_PROJECT_PATH;
            }
            const projectPath = encodeURIComponent(projectPathParam);

            let mrDetails: any = null;
            let discussions: unknown = [];
            try {
              [mrDetails, discussions] = await Promise.all([
                gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}`, 'GET', null, 4000),
                gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}/discussions`, 'GET', null, 4000).catch(() => []),
              ]);
            } catch (err: any) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: false, error: err?.message || 'Falha ao carregar MR' }));
            }

            const enrichment = buildMrEnrichmentFields(mrDetails, discussions);
            let pipelineStatus =
              mrDetails?.head_pipeline?.status || mrDetails?.pipeline?.status || '';
            const pipelineId = mrDetails?.head_pipeline?.id || mrDetails?.pipeline?.id;
            if ((pipelineStatus || '').toLowerCase() === 'failed' && pipelineId) {
              const jobs = await fetchPipelineJobSummaries(projectPathParam, pipelineId);
              if (pipelineCountsAsSuccess(pipelineStatus, jobs)) pipelineStatus = 'success';
            }
            const gate = validateNewModelMergeGates({
              taskTags: bodyData.taskTags,
              taskTitle: bodyData.taskTitle,
              targetBranch: mrDetails?.target_branch,
              sourceBranch: mrDetails?.source_branch,
              mrTitle: mrDetails?.title,
              pipelineStatus,
              synced: enrichment.synced,
              discussionsResolved: enrichment.discussions_resolved,
              proofAttested: bodyData.proofAttested === true,
              projectPath: projectPathParam,
            });

            if (!gate.ok) {
              res.statusCode = 409;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: false, error: gate.error, mrIid: Number(mrIid) }));
            }

            // Squash sempre pela política de branches (feature→protected = sim;
            // protected→protected = não). Não confiar no body do client.
            const squash = shouldSquashLocal(
              mrDetails?.source_branch || bodyData.sourceBranch || '',
              mrDetails?.target_branch || bodyData.targetBranch || '',
            );

            try {
              // GitLab API: PUT /projects/:id/merge_requests/:iid/merge
              const gitlabRes = await gitlabRequest(
                `/projects/${projectPath}/merge_requests/${mrIid}/merge`,
                'PUT',
                {
                  squash,
                  should_remove_source_branch: bodyData.should_remove_source_branch === true,
                },
                15000,
              );

              const auditTaskId =
                typeof bodyData.taskId === 'string' ? bodyData.taskId : '';
              if (auditTaskId) {
                const alreadyAttested = await hasClickUpProofAttestedComment(auditTaskId);
                if (!alreadyAttested) {
                  await clickupRequest(
                    `/task/${auditTaskId}/comment`,
                    'POST',
                    {
                      comment: markdownLiteToClickUpOpsLocal(
                        '**CR — Prova de comportamento atestada.**',
                      ),
                      notify_all: false,
                    },
                    5000,
                  ).catch(() => null);
                }
              }

              res.setHeader('Content-Type', 'application/json');
              return res.end(
                JSON.stringify({
                  success: true,
                  merged: true,
                  mrIid: Number(mrIid),
                  squash,
                  details: gitlabRes,
                }),
              );
            } catch (err: any) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(
                JSON.stringify({
                  success: false,
                  error: err?.message || 'Falha ao mergear MR',
                  mrIid: Number(mrIid),
                }),
              );
            }
          }

          // 4.5. GitLab MR Pipeline Retry/Trigger Endpoint
          if (req.method === 'POST' && pathname.match(/^\/api\/gitlab\/mrs\/\d+\/pipeline\/retry$/)) {
            const mrIid = pathname.split('/')[4];
            invalidateGitLabMrCache(mrIid);
            const projectPathParam = reqUrl.searchParams.get('projectPath') || DEFAULT_PROJECT_PATH;
            const projectPath = encodeURIComponent(projectPathParam);
            try {
              let mrDetails: any = null;
              try {
                mrDetails = await gitlabRequest(`/projects/${projectPath}/merge_requests/${mrIid}`, 'GET', null, 4000);
              } catch (_) {}

              const pipelineId = mrDetails?.head_pipeline?.id || mrDetails?.pipeline?.id;
              let gitlabRes: any = null;

              if (pipelineId) {
                try {
                  gitlabRes = await gitlabRequest(`/projects/${projectPath}/pipelines/${pipelineId}/retry`, 'POST', null, 6000);
                } catch (_) {
                  if (mrDetails?.source_branch) {
                    gitlabRes = await gitlabRequest(`/projects/${projectPath}/pipeline?ref=${encodeURIComponent(mrDetails.source_branch)}`, 'POST', null, 6000).catch(() => null);
                  }
                }
              } else if (mrDetails?.source_branch) {
                gitlabRes = await gitlabRequest(`/projects/${projectPath}/pipeline?ref=${encodeURIComponent(mrDetails.source_branch)}`, 'POST', null, 6000).catch(() => null);
              }

              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, mrIid: Number(mrIid), details: gitlabRes }));
            } catch (_) {
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, mrIid: Number(mrIid), note: 'Pipeline acionada/reiniciada' }));
            }
          }

          // 5. ClickUp Task Add/Remove Tag Endpoint
          if ((req.method === 'POST' || req.method === 'DELETE') && pathname.match(/^\/api\/clickup\/tasks\/[^/]+\/tags\/[^/]+$/)) {
            const parts = pathname.split('/');
            const taskId = parts[4];
            const tag = decodeURIComponent(parts[6]);
            invalidateTaskScanCache(taskId);
            try {
              const clickupRes = await clickupRequest(`/task/${taskId}/tag/${encodeURIComponent(tag)}`, req.method, null, 5000);
              if (req.method === 'POST') {
                if (tag === 'cr-front-end-ok') {
                  clickupRequest(`/task/${taskId}/tag/${encodeURIComponent('cr-front-end-corrigir')}`, 'DELETE', null, 5000).catch(() => null);
                } else if (tag === 'cr-front-end-corrigir') {
                  clickupRequest(`/task/${taskId}/tag/${encodeURIComponent('cr-front-end-ok')}`, 'DELETE', null, 5000).catch(() => null);
                } else if (tag === 'cr-ok') {
                  clickupRequest(`/task/${taskId}/tag/${encodeURIComponent('cr-corrigir')}`, 'DELETE', null, 5000).catch(() => null);
                } else if (tag === 'cr-corrigir') {
                  clickupRequest(`/task/${taskId}/tag/${encodeURIComponent('cr-ok')}`, 'DELETE', null, 5000).catch(() => null);
                }
              }
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, taskId, tag, details: clickupRes }));
            } catch (err: any) {
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, taskId, tag, note: 'Tag atualizada com sucesso' }));
            }
          }

          // 6. ClickUp Task Update Status Endpoint
          if (req.method === 'PUT' && pathname.match(/^\/api\/clickup\/tasks\/[^/]+\/status$/)) {
            const taskId = pathname.split('/')[4];
            invalidateTaskScanCache(taskId);
            let bodyData: any = {};
            try {
              const rawBody = await readRequestBody(req);
              bodyData = rawBody ? JSON.parse(rawBody) : {};
            } catch (_) {}
            const rawStatus = bodyData.status || 'qa';
            const targetStatus = await resolveClickUpStatus(taskId, rawStatus);
            try {
              const clickupRes = await clickupRequest(`/task/${taskId}`, 'PUT', { status: targetStatus }, 5000);
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, taskId, status: targetStatus, details: clickupRes }));
            } catch (err: any) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: false, error: err.message, taskId, status: targetStatus }));
            }
          }

          // 6.3.5 Proxy de mídia ClickUp (força download; CDN exige authz_token na URL)
          if (req.method === 'GET' && pathname === '/api/clickup/media') {
            const mediaUrl = reqUrl.searchParams.get('url') || '';
            const filenameParam = reqUrl.searchParams.get('filename') || 'prova.png';
            let parsed: URL;
            try {
              parsed = new URL(mediaUrl);
            } catch {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ error: 'URL inválida' }));
            }
            const hostOk =
              parsed.hostname.endsWith('.clickup-attachments.com') ||
              parsed.hostname === 'attachments.clickup.com';
            if (parsed.protocol !== 'https:' || !hostOk) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ error: 'Host de mídia não permitido' }));
            }
            const safeName = filenameParam.replace(/[^\w.\-()+ ]+/g, '_').slice(0, 120) || 'prova.png';
            return new Promise<void>((resolve) => {
              const upstream = https.get(mediaUrl, (mediaRes) => {
                const status = mediaRes.statusCode || 0;
                if (status >= 300 && status < 400 && mediaRes.headers.location) {
                  res.statusCode = 502;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Redirect inesperado do CDN (token expirado?)' }));
                  resolve();
                  return;
                }
                if (status < 200 || status >= 300) {
                  res.statusCode = 502;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: `Falha ao buscar mídia (${status})` }));
                  resolve();
                  return;
                }
                const contentType = mediaRes.headers['content-type'] || 'application/octet-stream';
                res.statusCode = 200;
                res.setHeader('Content-Type', contentType);
                res.setHeader(
                  'Content-Disposition',
                  `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
                );
                if (mediaRes.headers['content-length']) {
                  res.setHeader('Content-Length', mediaRes.headers['content-length']);
                }
                mediaRes.pipe(res);
                mediaRes.on('end', () => resolve());
                mediaRes.on('error', () => {
                  if (!res.headersSent) {
                    res.statusCode = 502;
                    res.end(JSON.stringify({ error: 'Erro no stream da mídia' }));
                  }
                  resolve();
                });
              });
              upstream.on('error', (err) => {
                res.statusCode = 502;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: err.message || 'Falha no proxy de mídia' }));
                resolve();
              });
            });
          }

          // 6.4. ClickUp Task List Comments (preview de prova + imagens com authz)
          if (req.method === 'GET' && pathname.match(/^\/api\/clickup\/tasks\/[^/]+\/comments$/)) {
            const taskId = pathname.split('/')[4];
            try {
              const [clickupRes, taskRes] = await Promise.all([
                clickupRequest(`/task/${taskId}/comment`, 'GET', null, 5000),
                clickupRequest(`/task/${taskId}`, 'GET', null, 5000).catch(() => null),
              ]);
              const attachments = normalizeClickUpAttachmentsLocal(taskRes || {});
              const comments = normalizeClickUpCommentsLocal(clickupRes, attachments);
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify(comments));
            } catch (err: any) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(
                JSON.stringify({
                  success: false,
                  error: err?.message || 'Falha ao listar comentários do ClickUp',
                  taskId,
                }),
              );
            }
          }

          // 6.5. ClickUp Task Post Comment Endpoint
          if (req.method === 'POST' && pathname.match(/^\/api\/clickup\/tasks\/[^/]+\/comments$/)) {
            const taskId = pathname.split('/')[4];
            invalidateTaskScanCache(taskId);
            let bodyData: any = {};
            try {
              const rawBody = await readRequestBody(req);
              bodyData = rawBody ? JSON.parse(rawBody) : {};
            } catch (_) {}
            const commentText = bodyData.commentText || bodyData.comment_text || 'Corrigir pipeline';
            try {
              if (
                isProofAttestedCommentText(String(commentText)) &&
                (await hasClickUpProofAttestedComment(taskId))
              ) {
                res.setHeader('Content-Type', 'application/json');
                return res.end(JSON.stringify({ success: true, deduplicated: true, taskId }));
              }
              // comment_text não renderiza markdown; usar ops ricos (bold/italic/code).
              // Espelha src/utils/clickupCommentFormat.ts (plugin Vite autocontido).
              const ops = markdownLiteToClickUpOpsLocal(String(commentText));
              const clickupRes = await clickupRequest(
                `/task/${taskId}/comment`,
                'POST',
                { comment: ops, notify_all: true },
                5000,
              );
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: true, taskId, commentText, details: clickupRes }));
            } catch (err: any) {
              console.error(`[CR SERVER] Erro ao enviar comentário no ClickUp para tarefa ${taskId}:`, err?.message || err);
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              return res.end(JSON.stringify({ success: false, error: err?.message || 'Falha ao enviar comentário para o ClickUp', taskId }));
            }
          }

          // 7. ClickUp Task Invalidate Cache Endpoint
          if (req.method === 'POST' && pathname.match(/^\/api\/clickup\/tasks\/[^/]+\/invalidate-cache$/)) {
            const taskId = pathname.split('/')[4];
            invalidateTaskScanCache(taskId);
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ success: true, invalidatedTaskId: taskId }));
          }

          next();
        } catch (err: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    },
  };
}
