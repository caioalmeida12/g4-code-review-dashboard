/** Jobs que falham sem ser erro de código. Não bloqueiam o CR nem devolvem a task. */
const NON_BLOCKING_PIPELINE_JOBS = ['pnpm-audit', 'clickup-on-pipeline-fail'] as const;

export type PipelineHealth = 'ok' | 'warning' | 'failed' | 'running' | 'pending' | 'unknown';

export function isNonBlockingPipelineJob(name: string | null | undefined): boolean {
  const normalized = (name || '').trim().toLowerCase();
  if (!normalized) return false;
  return NON_BLOCKING_PIPELINE_JOBS.some(
    (job) => normalized === job || normalized.startsWith(`${job}:`) || normalized.startsWith(`${job} `),
  );
}

export function classifyPipelineHealth(
  status: string | null | undefined,
  jobs?: Array<{ name?: string | null; status?: string | null }> | null,
): PipelineHealth {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'success') return 'ok';
  if (normalized === 'running') return 'running';
  if (normalized === 'pending' || normalized === 'created') return 'pending';
  if (normalized !== 'failed') return 'unknown';

  const failed = (jobs || []).filter((job) => (job.status || '').toLowerCase() === 'failed');
  if (failed.length === 0) return 'failed';
  const hasRealFailure = failed.some((job) => !isNonBlockingPipelineJob(job.name));
  return hasRealFailure ? 'failed' : 'warning';
}

/** Pipeline verde para gate, flush e devolução. Aviso (pnpm-audit / clickup-on-pipeline-fail) conta como ok. */
export function pipelineCountsAsSuccess(
  status: string | null | undefined,
  jobs?: Array<{ name?: string | null; status?: string | null }> | null,
): boolean {
  const health = classifyPipelineHealth(status, jobs);
  return health === 'ok' || health === 'warning';
}

const FRONTEND_REPO_HINTS = ['front-end', 'frontend', 'flex-chat-react', 'flex-case-front-end'];

/** Extrai o nome curto do repositório a partir do projectPath (ex.: desenvolvimento/flex-api-ts → flex-api-ts). */
export function extractRepoName(projectPath?: string | null): string | null {
  const cleaned = (projectPath || '').trim().replace(/\/+$/, '');
  if (!cleaned) return null;
  const parts = cleaned.split('/').filter(Boolean);
  return parts[parts.length - 1] || null;
}

/** Monta comentário e tag de devolução de pipeline detectando o repo/API sem travar em front-end. */
export function buildPipelineReturnPayload(projectPath?: string | null): {
  comment: string;
  tag: string;
} {
  const repoName = extractRepoName(projectPath);
  if (!repoName) {
    return {
      comment: 'Corrigir pipeline',
      tag: 'cr-corrigir',
    };
  }
  const lower = repoName.toLowerCase();
  const isFrontendOnly = FRONTEND_REPO_HINTS.some((hint) => lower.includes(hint));
  return {
    comment: `Corrigir pipeline (${repoName})`,
    tag: isFrontendOnly ? 'cr-front-end-corrigir' : 'cr-corrigir',
  };
}
