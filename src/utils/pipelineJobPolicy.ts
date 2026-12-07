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

export type InfraErrorCategory = 'auth' | 'network' | 'runner';

export interface JobTraceDiagnosis {
  isInfraError: boolean;
  category?: InfraErrorCategory;
  label?: string;
  summary?: string;
  snippet?: string;
}

const ANSI_RE = /\x1b\[[0-9;]*[a-zA-Z]/g;
const GITLAB_TS_PREFIX_RE = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s+\d{2}[OE]\+?\s*/;

const INFRA_PATTERNS: Array<{
  category: InfraErrorCategory;
  label: string;
  summary: string;
  re: RegExp;
}> = [
  {
    category: 'auth',
    label: 'Autenticação / Token CI',
    summary: 'Falha de autenticação ou token expirado/sem permissão no runner.',
    re: /HTTP Basic: Access denied|Authentication failed|could not read Username|401 Unauthorized|403 Forbidden|invalid credentials|token.*expired/i,
  },
  {
    category: 'runner',
    label: 'Runner / Infraestrutura',
    summary: 'Falha operacional do GitLab Runner (disco, Docker ou preparação).',
    re: /No space left on device|Cannot connect to the Docker daemon|runner system failure|Job failed \(system failure\)|ERROR: Preparation failed/i,
  },
  {
    category: 'network',
    label: 'Rede / Registry / GitLab',
    summary: 'Falha temporária de rede ou indisponibilidade do registry/GitLab.',
    re: /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNRESET|502 Bad Gateway|503 Service Unavailable|504 Gateway Timeout|unable to access/i,
  },
];

const ERROR_LINE_RE = /fatal:|HTTP Basic|Authentication failed|ERROR|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|No space left|Preparation failed|50[234] /i;

/** Analisa o log de um job falhado para diferenciar falha de infra/CI de falha de código. */
export function classifyJobTraceInfraError(
  traceText: string | null | undefined,
  jobName?: string | null,
): JobTraceDiagnosis {
  if (!traceText) return { isInfraError: false };
  const clean = traceText.replace(ANSI_RE, '');
  const matched = INFRA_PATTERNS.find((p) => p.re.test(clean));
  if (!matched) {
    return { isInfraError: false };
  }

  const lines = clean
    .split(/\r?\n/)
    .map((line) => line.replace(GITLAB_TS_PREFIX_RE, '').trim())
    .filter(Boolean);

  const relevant: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (!ERROR_LINE_RE.test(line)) continue;
    const shortLine = line.length > 180 ? `${line.slice(0, 177)}...` : line;
    if (seen.has(shortLine)) continue;
    seen.add(shortLine);
    relevant.push(shortLine);
    if (relevant.length >= 3) break;
  }

  return {
    isInfraError: true,
    category: matched.category,
    label: matched.label,
    summary: jobName ? `${matched.summary} (job: ${jobName})` : matched.summary,
    snippet: relevant.length > 0 ? relevant.join('\n') : undefined,
  };
}
