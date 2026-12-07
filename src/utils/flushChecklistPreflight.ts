import { classifyPipelineHealth, pipelineCountsAsSuccess } from './pipelineJobPolicy';

export type FlushChecklistStatus =
  | 'ready'
  | 'missing_proof'
  | 'missing_diff'
  | 'no_mrs'
  | 'loading';

export interface FlushChecklistStatusInput {
  proofAttested: boolean;
  /** null = MRs ainda não carregadas */
  mrIids: number[] | null;
  allDiffsReviewed: boolean;
}

export function classifyFlushChecklistStatus(
  input: FlushChecklistStatusInput,
): FlushChecklistStatus {
  if (input.mrIids === null) return 'loading';
  if (input.mrIids.length === 0) return 'no_mrs';
  if (!input.proofAttested) return 'missing_proof';
  if (!input.allDiffsReviewed) return 'missing_diff';
  return 'ready';
}

export interface FlushChecklistSummary {
  ready: number;
  missing_proof: number;
  missing_diff: number;
  no_mrs: number;
  loading: number;
  /** Tarefas que o lote vai ignorar por checklist (exceto loading). */
  blocked: number;
}

export function summarizeFlushChecklistPreflight(
  statuses: FlushChecklistStatus[],
): FlushChecklistSummary {
  const summary: FlushChecklistSummary = {
    ready: 0,
    missing_proof: 0,
    missing_diff: 0,
    no_mrs: 0,
    loading: 0,
    blocked: 0,
  };
  for (const status of statuses) {
    summary[status] += 1;
    if (status !== 'ready' && status !== 'loading') {
      summary.blocked += 1;
    }
  }
  return summary;
}

export const FLUSH_CHECKLIST_STATUS_LABEL: Record<FlushChecklistStatus, string> = {
  ready: 'Checklist ok',
  missing_proof: 'Falta prova',
  missing_diff: 'Falta diff',
  no_mrs: 'Sem MR',
  loading: 'Carregando MRs…',
};

/** Ação prevista pelo Flush na pré-voo (inclui automações sem prova). */
export type FlushPreflightAction =
  | 'loading'
  | 'no_mrs'
  | 'auto_return_conflict'
  | 'auto_return_base'
  | 'auto_return_sync'
  | 'auto_retry_pipeline'
  | 'auto_pipeline_running'
  | 'ready_to_advance'
  | 'waiting_human_review';

export const FLUSH_PREFLIGHT_ACTION_LABEL: Record<FlushPreflightAction, string> = {
  loading: 'Carregando MRs…',
  no_mrs: 'Sem MR',
  auto_return_conflict: 'Devolver (conflito)',
  auto_return_base: 'Devolver (base errada)',
  auto_return_sync: 'Devolver (desatualizada)',
  auto_retry_pipeline: 'Disparar pipeline',
  auto_pipeline_running: 'Pipeline rodando',
  ready_to_advance: 'Pronta p/ avançar',
  waiting_human_review: 'Aguardando prova/diff',
};

export interface FlushPreflightMrSnapshot {
  iid?: number;
  has_conflicts?: boolean;
  merge_status?: string;
  detailed_merge_status?: string;
  pipeline?: { status?: string; jobs?: Array<{ name?: string; status?: string }> };
  pipeline_status?: string;
  synced?: boolean;
  title?: string;
  source_branch?: string;
  project_path?: string;
  target_branch?: string;
}

export function mrRowHasMergeConflict(mr: FlushPreflightMrSnapshot): boolean {
  return (
    Boolean(mr.has_conflicts) ||
    mr.merge_status === 'cannot_be_merged' ||
    mr.detailed_merge_status === 'conflict'
  );
}

export function taskMrsHaveMergeConflict(
  mrs: FlushPreflightMrSnapshot[],
  taskHasConflicts?: boolean,
): boolean {
  if (taskHasConflicts) return true;
  return mrs.some(mrRowHasMergeConflict);
}

function getMrPipelineStatus(mr: FlushPreflightMrSnapshot): string | undefined {
  return mr.pipeline?.status || mr.pipeline_status;
}

export interface FlushMrsPipelineState {
  allSuccess: boolean;
  anyRunning: boolean;
  anyNeedsRetry: boolean;
}

export function evaluateFlushMrsPipelineState(mrs: FlushPreflightMrSnapshot[]): FlushMrsPipelineState {
  let allSuccess = mrs.length > 0;
  let anyRunning = false;
  let anyNeedsRetry = false;

  for (const mr of mrs) {
    const status = getMrPipelineStatus(mr);
    if (pipelineCountsAsSuccess(status, mr.pipeline?.jobs)) continue;
    allSuccess = false;
    const health = classifyPipelineHealth(status, mr.pipeline?.jobs);
    if (health === 'running' || health === 'pending') {
      anyRunning = true;
    } else if (health === 'failed' || health === 'unknown') {
      anyNeedsRetry = true;
    }
  }

  return { allSuccess, anyRunning, anyNeedsRetry };
}

export interface ClassifyFlushPreflightActionInput {
  mrs: FlushPreflightMrSnapshot[] | null;
  taskHasConflicts?: boolean;
  proofAttested: boolean;
  allDiffsReviewed: boolean;
  /** Modelo novo: avaliação de base/sync; omitir no antigo se usar só wrongBaseCount */
  baseOk?: boolean;
  synced?: boolean;
  wrongBaseCount?: number;
  runPipelines?: boolean;
}

export function classifyFlushPreflightAction(
  input: ClassifyFlushPreflightActionInput,
): FlushPreflightAction {
  if (input.mrs === null) return 'loading';
  if (input.mrs.length === 0) return 'no_mrs';

  if (taskMrsHaveMergeConflict(input.mrs, input.taskHasConflicts)) {
    return 'auto_return_conflict';
  }

  const wrongBase =
    (input.wrongBaseCount ?? 0) > 0 || (input.baseOk !== undefined && !input.baseOk);
  if (wrongBase) return 'auto_return_base';

  if (input.synced !== undefined && !input.synced) {
    return 'auto_return_sync';
  }

  const pipelineState = evaluateFlushMrsPipelineState(input.mrs);
  if (pipelineState.anyRunning) return 'auto_pipeline_running';
  if (pipelineState.anyNeedsRetry && input.runPipelines !== false) {
    return 'auto_retry_pipeline';
  }

  const checklistOk = input.proofAttested && input.allDiffsReviewed && pipelineState.allSuccess;
  if (checklistOk) return 'ready_to_advance';

  return 'waiting_human_review';
}

export interface FlushPreflightBucketSummary {
  ready: number;
  auto: number;
  blocked: number;
  loading: number;
}

const AUTO_PREFLIGHT_ACTIONS: FlushPreflightAction[] = [
  'auto_return_conflict',
  'auto_return_base',
  'auto_return_sync',
  'auto_retry_pipeline',
  'auto_pipeline_running',
];

export function summarizeFlushPreflightBuckets(
  actions: FlushPreflightAction[],
): FlushPreflightBucketSummary {
  const summary: FlushPreflightBucketSummary = {
    ready: 0,
    auto: 0,
    blocked: 0,
    loading: 0,
  };
  for (const action of actions) {
    if (action === 'loading') {
      summary.loading += 1;
    } else if (action === 'ready_to_advance') {
      summary.ready += 1;
    } else if (AUTO_PREFLIGHT_ACTIONS.includes(action)) {
      summary.auto += 1;
    } else if (action === 'waiting_human_review' || action === 'no_mrs') {
      summary.blocked += 1;
    }
  }
  return summary;
}