import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTasks, useTaskComments, taskQueryKeys } from '../../hooks/entities/useTasks';
import {
  useApproveMR,
  useMergeMR,
  useUpdateTaskStatus,
  useRetryMRPipeline,
  useReturnToCorrectionForConflict,
  useReturnWithReason,
  type ConflictingMRInfo,
} from '../../hooks/entities/useCRActions';
import { resolveEffectiveCrModel } from '../../utils/crModel';
import { evaluateTaskMergeReadiness } from '../../utils/newModelGates';
import { expectedTargetLabel, listWrongBaseBranches } from '../../utils/baseClassification';
import { mismatchToReturnReason } from '../../utils/mergePolicy';
import { isProofAttestedInSession } from '../../utils/proofAttestationSession';
import { areAllMrsDiffReviewedInSession } from '../../utils/diffReviewSession';
import { canFlushAdvanceTask } from '../../utils/canFlushAdvanceTask';
import { PROOF_ATTESTATION_REASON, hasProofAttestedComment } from '../../utils/proofAttestation';
import {
  classifyFlushPreflightAction,
  summarizeFlushPreflightBuckets,
  FLUSH_PREFLIGHT_ACTION_LABEL,
  taskMrsHaveMergeConflict,
  mrRowHasMergeConflict,
  evaluateFlushMrsPipelineState,
  type FlushPreflightAction,
  type FlushPreflightMrSnapshot,
} from '../../utils/flushChecklistPreflight';
import { buildCrActionContext } from '../../utils/crActionContext';
import type { GitLabMR } from '../../types/mr';
import { logCrAction } from '../../utils/logCrAction';
import {
  Zap,
  X,
  Loader2,
  CheckCircle2,
  Play,
  Layers,
  Clock,
  ShieldAlert,
  ExternalLink,
} from 'lucide-react';
import type { ClickUpTask } from '../../types/task';
import { useBranchMapVersion } from '../../hooks/entities/useBranchMap';
import { classifyPipelineHealth, pipelineCountsAsSuccess } from '../../utils/pipelineJobPolicy';

interface FlushModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export interface FlushLogEntry {
  taskId: string;
  customId?: string;
  taskName: string;
  type: 'advanced' | 'retried' | 'running' | 'skipped' | 'returned';
  message: string;
  details?: string;
}

interface FlushPreflightRow {
  taskId: string;
  customId?: string;
  taskName: string;
  action: FlushPreflightAction;
}

type FlushMrRow = {
  iid?: number;
  project_path?: string;
  pipeline?: { status?: string; jobs?: Array<{ name?: string; status?: string }> };
  pipeline_status?: string;
};

function getMrPipelineStatus(mr: FlushMrRow): string | undefined {
  return mr.pipeline?.status || mr.pipeline_status;
}

type ObjectivePipelineFlushOutcome =
  | { logType: 'retried'; message: string; details: string; retriedMRCount: number }
  | { logType: 'running'; message: string; details: string }
  | { logType: 'idle' };

async function flushObjectivePipelines(options: {
  mrs: FlushMrRow[];
  runPipelines: boolean;
  retryPipeline: (mr: FlushMrRow) => Promise<unknown>;
}): Promise<ObjectivePipelineFlushOutcome> {
  const state = evaluateFlushMrsPipelineState(options.mrs);
  if (state.allSuccess) return { logType: 'idle' };

  if (state.anyRunning) {
    return {
      logType: 'running',
      message: 'Pipeline em andamento.',
      details: 'Aguardando conclusão da pipeline no GitLab antes de avançar/mergear.',
    };
  }

  if (!options.runPipelines) {
    return { logType: 'idle' };
  }

  let retriedMRCount = 0;
  for (const mr of options.mrs) {
    const pipelineStatus = getMrPipelineStatus(mr);
    if (pipelineCountsAsSuccess(pipelineStatus, mr.pipeline?.jobs)) continue;
    const health = classifyPipelineHealth(pipelineStatus, mr.pipeline?.jobs);
    if (health !== 'failed' && health !== 'unknown') continue;
    if (mr.iid == null) continue;
    await options.retryPipeline(mr);
    retriedMRCount++;
  }

  if (retriedMRCount > 0) {
    return {
      logType: 'retried',
      retriedMRCount,
      message: `Pipeline acionada/reiniciada em ${retriedMRCount} MR(s) no GitLab.`,
      details: 'Pipelines pendentes/falhadas foram disparadas; avanço/merge exige prova + diff revisado.',
    };
  }

  return { logType: 'idle' };
}

const PREFLIGHT_SUMMARY_READY =
  'rounded border px-2 py-1.5 bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-200';
const PREFLIGHT_SUMMARY_READY_LABEL = 'text-emerald-700 dark:text-emerald-400';
const PREFLIGHT_SUMMARY_AUTO =
  'rounded border px-2 py-1.5 bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/50 dark:border-sky-800/70 dark:text-sky-200';
const PREFLIGHT_SUMMARY_AUTO_LABEL = 'text-sky-700 dark:text-sky-400';
const PREFLIGHT_SUMMARY_BLOCKED =
  'rounded border px-2 py-1.5 bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800/70 dark:text-amber-200';
const PREFLIGHT_SUMMARY_BLOCKED_LABEL = 'text-amber-700 dark:text-amber-400';
const PREFLIGHT_SUMMARY_NEUTRAL =
  'rounded border px-2 py-1.5 bg-muted/60 border-border text-foreground';
const PREFLIGHT_SUMMARY_NEUTRAL_LABEL = 'text-muted-foreground';

function preflightSortPriority(action: FlushPreflightAction): number {
  if (action === 'loading') return 2;
  if (action === 'ready_to_advance' || action.startsWith('auto_')) return 0;
  return 1;
}

function preflightActionBadgeClass(action: FlushPreflightAction): string {
  if (action === 'ready_to_advance') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800';
  }
  if (action === 'loading' || action === 'no_mrs') {
    return 'bg-muted/80 text-foreground border-border';
  }
  if (action.startsWith('auto_')) {
    return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-800';
  }
  return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800';
}

function flushLogBadgeClass(type: FlushLogEntry['type']): string {
  switch (type) {
    case 'advanced':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800';
    case 'retried':
      return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800';
    case 'running':
      return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-800';
    case 'returned':
      return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800';
    default:
      return 'bg-muted/80 text-foreground border-border';
  }
}

function formatInspectorCommentDate(raw: string | null | undefined): string {
  if (!raw) return '—';
  const asNum = Number(raw);
  const date = Number.isFinite(asNum) && asNum > 1e11 ? new Date(asNum) : new Date(raw);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function FlushTaskInspector({
  task,
  row,
  mrs,
  isExcluded,
  onToggleExclude,
  enabled,
}: {
  task: ClickUpTask | undefined;
  row: FlushPreflightRow;
  mrs: FlushPreflightMrSnapshot[];
  isExcluded: boolean;
  onToggleExclude: () => void;
  enabled: boolean;
}) {
  const { comments, isLoading: commentsLoading } = useTaskComments(row.taskId, enabled);

  const hasFlushAction =
    row.action.startsWith('auto_') || row.action === 'ready_to_advance';

  const wrongBases = useMemo(
    () => listWrongBaseBranches(row.taskName, mrs as GitLabMR[]),
    [row.taskName, mrs],
  );
  const conflictingMrs = useMemo(() => mrs.filter((mr) => mrRowHasMergeConflict(mr)), [mrs]);
  const expectedBase = useMemo(() => expectedTargetLabel(row.taskName), [row.taskName]);

  const plannedActionDetail = useMemo(() => {
    switch (row.action) {
      case 'auto_return_base':
        return (
          <div className="space-y-1 text-[11px]">
            <p>MRs com target incorreto (esperado: {expectedBase}):</p>
            <ul className="list-disc pl-4 space-y-0.5 font-mono text-muted-foreground">
              {wrongBases.map((wb) => (
                <li key={wb.mrIid}>
                  !{wb.mrIid}: {wb.sourceBranch || '?'} → {wb.targetBranch}
                </li>
              ))}
            </ul>
          </div>
        );
      case 'auto_return_conflict':
        return (
          <div className="space-y-1 text-[11px]">
            <p>MRs em conflito de merge:</p>
            <ul className="list-disc pl-4 space-y-0.5 font-mono text-muted-foreground">
              {conflictingMrs.map((mr) => (
                <li key={mr.iid}>
                  !{mr.iid} {mr.title ? `— ${mr.title}` : ''}
                </li>
              ))}
            </ul>
          </div>
        );
      case 'auto_retry_pipeline':
        return (
          <div className="space-y-1 text-[11px]">
            <p>Disparar/reiniciar pipeline nas MRs abaixo (jobs falhados ou status inválido):</p>
            <ul className="list-disc pl-4 space-y-0.5 font-mono text-muted-foreground">
              {mrs.map((mr) => {
                const st = getMrPipelineStatus(mr);
                const failedJobs =
                  mr.pipeline?.jobs?.filter((j) => j.status === 'failed').map((j) => j.name) ?? [];
                return (
                  <li key={mr.iid}>
                    !{mr.iid}: pipeline {st || 'unknown'}
                    {failedJobs.length > 0 ? ` — falhou: ${failedJobs.join(', ')}` : ''}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      case 'auto_pipeline_running':
        return (
          <p className="text-[11px] text-muted-foreground">
            Pipeline em execução no GitLab; o Flush aguardará conclusão antes de avançar.
          </p>
        );
      case 'auto_return_sync':
        return (
          <p className="text-[11px] text-muted-foreground">
            MR desatualizada em relação à base — devolução automática para sincronizar.
          </p>
        );
      case 'ready_to_advance':
        return (
          <p className="text-[11px] text-muted-foreground">
            Checklist completo (prova + diff + pipelines). O Flush vai aprovar/mergear conforme o
            modelo CR e mover para Homolog QA quando aplicável.
          </p>
        );
      case 'waiting_human_review':
        return (
          <p className="text-[11px] text-muted-foreground">
            Conflitos, base e pipelines estão OK. Aguarda apenas revisão humana (prova atestada e/ou
            diff revisado em todas as MRs).
          </p>
        );
      default:
        return (
          <p className="text-[11px] text-muted-foreground">{FLUSH_PREFLIGHT_ACTION_LABEL[row.action]}</p>
        );
    }
  }, [row.action, wrongBases, conflictingMrs, expectedBase, mrs]);

  return (
    <div
      className="border rounded-lg p-3 bg-card/80 space-y-3 min-h-[200px] flex flex-col"
      data-testid="flush-task-inspector"
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs font-bold text-primary">{row.customId || row.taskId}</p>
            <p className="text-xs font-medium text-foreground leading-snug">{row.taskName}</p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            {task?.url && (
              <a
                href={task.url}
                target="_blank"
                rel="noreferrer"
                className="text-[10px] text-primary hover:underline inline-flex items-center gap-0.5"
              >
                ClickUp <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {hasFlushAction && (
              <button
                type="button"
                onClick={onToggleExclude}
                className="text-[10px] font-semibold px-2 py-0.5 rounded border border-border hover:bg-muted whitespace-nowrap"
              >
                {isExcluded ? 'Incluir no Flush' : 'Pular neste Flush'}
              </button>
            )}
          </div>
        </div>
        <span
          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${preflightActionBadgeClass(row.action)}`}
        >
          {FLUSH_PREFLIGHT_ACTION_LABEL[row.action]}
        </span>
      </div>

      <div className="space-y-1">
        <p className="text-[10px] font-semibold uppercase text-muted-foreground">Ação planejada</p>
        {plannedActionDetail}
      </div>

      {mrs.length > 0 && (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">MRs vinculadas</p>
          <ul className="space-y-1 max-h-32 overflow-y-auto text-[11px]">
            {mrs.map((mr) => {
              const st = getMrPipelineStatus(mr);
              const webUrl = (mr as GitLabMR & { web_url?: string }).web_url;
              return (
                <li
                  key={mr.iid ?? mr.title}
                  className="flex items-center justify-between gap-2 border rounded px-2 py-1 bg-muted/40"
                >
                  <span className="font-mono min-w-0 truncate">
                    !{mr.iid}{' '}
                    <span className="text-muted-foreground font-sans">
                      {mr.project_path} · {mr.source_branch || '?'} → {mr.target_branch || '?'}
                    </span>
                    {st ? (
                      <span className="ml-1 text-[10px] text-sky-700 dark:text-sky-400">({st})</span>
                    ) : null}
                  </span>
                  {webUrl ? (
                    <a
                      href={webUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 text-[10px] text-primary hover:underline inline-flex items-center gap-0.5"
                    >
                      GitLab <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="space-y-1 flex-1 min-h-0">
        <p className="text-[10px] font-semibold uppercase text-muted-foreground">
          Comentários ClickUp
        </p>
        <div className="max-h-48 overflow-y-auto space-y-2 border rounded p-2 bg-muted/30 text-[11px]">
          {commentsLoading ? (
            <p className="text-muted-foreground flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" /> Carregando…
            </p>
          ) : comments.length === 0 ? (
            <p className="text-muted-foreground">Nenhum comentário.</p>
          ) : (
            comments.map((c) => {
              const text = c.text ?? (c as { comment_text?: string }).comment_text ?? '';
              const author =
                (c as { user?: string }).user ??
                (c as { user?: { username?: string } }).user?.username ??
                '—';
              return (
                <div key={c.id || text.slice(0, 20)} className="border-b border-border/60 pb-2 last:border-0">
                  <p className="text-[10px] text-muted-foreground">
                    {author} · {formatInspectorCommentDate((c as { date?: string }).date)}
                  </p>
                  <p className="text-foreground whitespace-pre-wrap">{text}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function collectConflictingMRs(mrs: any[]): ConflictingMRInfo[] {
  return mrs
    .filter(
      (mr) =>
        Boolean(mr.has_conflicts) ||
        mr.merge_status === 'cannot_be_merged' ||
        mr.detailed_merge_status === 'conflict',
    )
    .map((mr) => ({
      mrIid: mr.iid ?? mr.id,
      mrTitle: mr.title,
      projectName: mr.project_path,
      targetBranch: mr.target_branch,
    }));
}

export const FlushModal: React.FC<FlushModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { tasks } = useTasks({ status: 'code-review' });
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [runPipelines, setRunPipelines] = useState(true);
  const [progress, setProgress] = useState({ current: 0, total: 0, currentTaskName: '' });
  const [logFilter, setLogFilter] = useState<'all' | 'advanced' | 'retried' | 'skipped'>('all');
  const [logs, setLogs] = useState<FlushLogEntry[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    advanced: 0,
    retried: 0,
    running: 0,
    returned: 0,
    skipped: 0,
  });
  /** null = ainda carregando; map taskId → MRs do GitLab */
  const [mrsByTask, setMrsByTask] = useState<Record<string, FlushPreflightMrSnapshot[]> | null>(
    null,
  );
  const queryClient = useQueryClient();
  const [preflightError, setPreflightError] = useState<string | null>(null);
  const [inspectedTaskId, setInspectedTaskId] = useState<string | null>(null);
  const [excludedTaskIds, setExcludedTaskIds] = useState<Set<string>>(() => new Set());

  const approveMRMutation = useApproveMR();
  const mergeMRMutation = useMergeMR();
  const updateStatusMutation = useUpdateTaskStatus();
  const retryPipelineMutation = useRetryMRPipeline();
  const returnToCorrectionMutation = useReturnToCorrectionForConflict();
  const returnWithReasonMutation = useReturnWithReason();
  const branchMapVersion = useBranchMapVersion();
  void branchMapVersion;

  const candidateTasks = useMemo(
    () =>
      tasks.filter((t) => {
        const statusLower = (t.status?.status || '').toLowerCase();
        return statusLower === 'code review' || statusLower === 'code-review';
      }),
    [tasks],
  );

  useEffect(() => {
    if (!isOpen) {
      setMrsByTask(null);
      setPreflightError(null);
      setInspectedTaskId(null);
      setExcludedTaskIds(new Set());
      return;
    }

    let cancelled = false;
    setMrsByTask(null);
    setPreflightError(null);

    const load = async () => {
      try {
        const entries = await Promise.all(
          candidateTasks.map(async (task) => {
            const res = await fetch(`/api/gitlab/tasks/${task.id}/mrs`);
            if (!res.ok) throw new Error(`Falha ao obter MRs de ${task.custom_id || task.id}`);
            const mrs: FlushPreflightMrSnapshot[] = await res.json();
            return [task.id, mrs || []] as const;
          }),
        );
        if (cancelled) return;
        setMrsByTask(Object.fromEntries(entries));
      } catch (err: any) {
        if (cancelled) return;
        setPreflightError(err?.message || 'Falha ao carregar pré-voo do Flush');
        setMrsByTask({});
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, candidateTasks]);

  const resolveProofAttested = useCallback(
    (taskId: string) => {
      if (isProofAttestedInSession(taskId)) return true;
      const comments = queryClient.getQueryData(taskQueryKeys.comments(taskId)) as
        | Array<{ text?: string | null; comment_text?: string | null }>
        | undefined;
      return hasProofAttestedComment(comments ?? null);
    },
    [queryClient],
  );

  const preflightRows: FlushPreflightRow[] = useMemo(() => {
    return candidateTasks.map((task) => {
      const mrs = mrsByTask ? mrsByTask[task.id] ?? [] : null;
      const mrIids =
        mrs == null
          ? null
          : mrs.map((mr) => Number(mr.iid)).filter((iid) => Number.isFinite(iid));
      const proofAttested = resolveProofAttested(task.id);
      const allDiffsReviewed =
        mrIids != null && areAllMrsDiffReviewedInSession(task.id, mrIids);
      const crModel =
        mrs != null ? resolveEffectiveCrModel(task.tags, mrs as GitLabMR[]) : 'old';
      const readiness =
        mrs != null && crModel === 'new'
          ? evaluateTaskMergeReadiness(task, mrs as GitLabMR[], null, true)
          : null;
      const wrongBaseCount =
        mrs != null ? listWrongBaseBranches(task.name, mrs as GitLabMR[]).length : 0;

      return {
        taskId: task.id,
        customId: task.custom_id || undefined,
        taskName: task.name,
        action: classifyFlushPreflightAction({
          mrs,
          taskHasConflicts: Boolean(task.has_conflicts),
          proofAttested,
          allDiffsReviewed,
          baseOk: readiness?.baseOk,
          synced: readiness?.synced,
          wrongBaseCount,
          runPipelines,
        }),
      };
    });
  }, [candidateTasks, mrsByTask, runPipelines, resolveProofAttested]);

  const sortedPreflightRows = useMemo(() => {
    return [...preflightRows].sort((a, b) => {
      const pa = preflightSortPriority(a.action);
      const pb = preflightSortPriority(b.action);
      if (pa !== pb) return pa - pb;
      return (a.customId || a.taskId).localeCompare(b.customId || b.taskId);
    });
  }, [preflightRows]);

  const preflightSummary = useMemo(
    () => summarizeFlushPreflightBuckets(preflightRows.map((r) => r.action)),
    [preflightRows],
  );

  const taskById = useMemo(() => {
    return Object.fromEntries(candidateTasks.map((t) => [t.id, t]));
  }, [candidateTasks]);

  useEffect(() => {
    if (!isOpen || sortedPreflightRows.length === 0) return;
    setInspectedTaskId((prev) => {
      if (prev && sortedPreflightRows.some((r) => r.taskId === prev)) return prev;
      const firstWithAction = sortedPreflightRows.find(
        (r) => r.action.startsWith('auto_') || r.action === 'ready_to_advance',
      );
      return (firstWithAction ?? sortedPreflightRows[0]).taskId;
    });
  }, [isOpen, sortedPreflightRows]);

  const toggleTaskExcluded = useCallback((taskId: string) => {
    setExcludedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }, []);

  const inspectedRow = sortedPreflightRows.find((r) => r.taskId === inspectedTaskId);
  const inspectedMrs =
    inspectedTaskId && mrsByTask ? mrsByTask[inspectedTaskId] ?? [] : [];

  if (!isOpen) return null;

  const handleStartFlush = async () => {
    setIsProcessing(true);
    setIsFinished(false);
    setLogs([]);
    const newLogs: FlushLogEntry[] = [];
    let advancedCount = 0;
    let retriedCount = 0;
    let runningCount = 0;
    let returnedCount = 0;
    let skippedCount = 0;

    const totalCount = candidateTasks.length;
    setProgress({ current: 0, total: totalCount, currentTaskName: '' });

    let currentStep = 0;
    for (const task of candidateTasks) {
      currentStep++;
      const customId = task.custom_id || task.id;
      setProgress({
        current: currentStep,
        total: totalCount,
        currentTaskName: `[${customId}] ${task.name}`,
      });

      if (excludedTaskIds.has(task.id)) {
        skippedCount++;
        newLogs.push({
          taskId: task.id,
          customId,
          taskName: task.name,
          type: 'skipped',
          message: 'Pulada manualmente neste Flush',
          details: 'Desmarcada no pré-voo; nenhuma ação automática ou avanço aplicado.',
        });
        setLogs([...newLogs]);
        continue;
      }

      const hasBackEndOk = Boolean(
        task.has_back_ok ||
          task.tags?.some((t) => {
            const tagLower = t.name.toLowerCase().trim();
            return tagLower === 'cr-back-end-ok' || tagLower === 'cr-backend-ok' || tagLower === 'cr-back-ok';
          })
      );
      const isMixed = Boolean(
        task.is_mixed ||
          task.touches_backend ||
          task.tags?.some((t) => t.name.toLowerCase().includes('back'))
      );

      // Busca dados dos MRs para checar pipelines de todos os MRs da tarefa
      try {
        const res = await fetch(`/api/gitlab/tasks/${task.id}/mrs`);
        if (!res.ok) throw new Error('Falha ao obter MRs da tarefa');
        const mrs: any[] = await res.json();

        if (!mrs || mrs.length === 0) {
          skippedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: 'Ignorada: Nenhum Merge Request encontrado.',
          });
          setLogs([...newLogs]);
          continue;
        }

        const crModel = resolveEffectiveCrModel(task.tags, mrs);
        const mrIids = mrs
          .map((mr) => Number(mr.iid))
          .filter((iid) => Number.isFinite(iid));
        const proofAttested = resolveProofAttested(task.id);
        const allDiffsReviewed = areAllMrsDiffReviewedInSession(task.id, mrIids);
        const readiness = evaluateTaskMergeReadiness(task, mrs, null, true);
        const wrongBases = listWrongBaseBranches(task.name, mrs);

        const retryPipelineForMr = (mr: FlushMrRow) =>
          retryPipelineMutation.mutateAsync({
            ...buildCrActionContext({ task, mr: mr as Partial<GitLabMR> }),
            mrIid: mr.iid as number,
            projectPath: mr.project_path,
            taskId: task.id,
          });

        // 1) Conflitos — independente de prova/diff
        if (taskMrsHaveMergeConflict(mrs, Boolean(task.has_conflicts))) {
          const conflictingMRs = collectConflictingMRs(mrs);
          await returnToCorrectionMutation.mutateAsync({
            ...buildCrActionContext({ task }),
            taskId: task.id,
            conflictingMRs: conflictingMRs.length > 0 ? conflictingMRs : undefined,
          });
          returnedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'returned',
            message: 'Retornada para Correção (Conflito de Merge)',
            details:
              'Tag cr-front-end-corrigir adicionada e status alterado para em correção (sem exigir prova/diff).',
          });
          setLogs([...newLogs]);
          continue;
        }

        // 2) Base errada / MR desatualizada
        const shouldReturnWrongBase =
          wrongBases.length > 0 || (crModel === 'new' && !readiness.baseOk);
        const shouldReturnNotSynced = crModel === 'new' && !readiness.synced;
        if (shouldReturnWrongBase || shouldReturnNotSynced) {
          const reasonId =
            mismatchToReturnReason(readiness.baseMismatch) ||
            (shouldReturnNotSynced ? 'mr_not_synced' : 'other');
          await returnWithReasonMutation.mutateAsync({
            ...buildCrActionContext({ task }),
            taskId: task.id,
            reasonId,
            wrongBases,
          });
          returnedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'returned',
            message: shouldReturnWrongBase
              ? `Devolvida (base errada — ${reasonId})`
              : `Devolvida (MR desatualizada — ${reasonId})`,
            details: 'Base/sync corrigidos automaticamente; prova/diff não era pré-requisito.',
          });
          setLogs([...newLogs]);
          continue;
        }

        // 3) Pipelines objetivas
        const pipelineOutcome = await flushObjectivePipelines({
          mrs,
          runPipelines,
          retryPipeline: retryPipelineForMr,
        });
        if (pipelineOutcome.logType === 'retried') {
          retriedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'retried',
            message: pipelineOutcome.message,
            details: pipelineOutcome.details,
          });
          setLogs([...newLogs]);
          continue;
        }
        if (pipelineOutcome.logType === 'running') {
          runningCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'running',
            message: pipelineOutcome.message,
            details: pipelineOutcome.details,
          });
          setLogs([...newLogs]);
          continue;
        }

        const pipelinesGreen = evaluateFlushMrsPipelineState(mrs).allSuccess;
        if (!pipelinesGreen && !runPipelines) {
          skippedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: 'Ignorada: Pipeline não executada (disparo de pipelines desativado).',
            details: 'Ative o disparo de pipelines ou corrija manualmente antes de avançar.',
          });
          setLogs([...newLogs]);
          continue;
        }

        if (crModel === 'new') {
          try {
            const flushDecision = canFlushAdvanceTask({
              proofAttested,
              allDiffsReviewed,
              mrCount: mrs.length,
              baseOk: true,
              synced: true,
              model: 'new',
              gateAllowed: readiness.gate.allowed,
              approveOnly: readiness.gate.approveOnly === true,
            });

            if (flushDecision.action === 'skip') {
              skippedCount++;
              if (flushDecision.reason === 'checklist_incomplete') {
                const checklistMsg = !proofAttested
                  ? `Modelo novo: ${PROOF_ATTESTATION_REASON}`
                  : 'Modelo novo: diff não revisado em todas as MRs';
                newLogs.push({
                  taskId: task.id,
                  customId,
                  taskName: task.name,
                  type: 'skipped',
                  message: 'Aguardando revisão humana (prova/diff)',
                  details: `${checklistMsg} — conflitos, base e pipelines já estão OK.`,
                });
              } else {
                const checklistMsg =
                  flushDecision.reason === 'gate_blocked'
                    ? `Modelo novo: merge bloqueado — ${readiness.gate.reason}`
                    : 'Modelo novo: ignorada';
                newLogs.push({
                  taskId: task.id,
                  customId,
                  taskName: task.name,
                  type: 'skipped',
                  message: checklistMsg,
                });
              }
              setLogs([...newLogs]);
              continue;
            }

            // Repo separado / branch antiga: só aprovar + Homolog QA (QA mergeia).
            if (readiness.gate.approveOnly) {
              for (const mr of mrs) {
                if (mr.iid == null) continue;
                await approveMRMutation.mutateAsync({
                  ...buildCrActionContext({ task, mr }),
                  mrIid: mr.iid,
                  projectPath: mr.project_path,
                  taskId: task.id,
                });
              }
              await updateStatusMutation.mutateAsync({ taskId: task.id, status: 'qa' });
              advancedCount++;
              newLogs.push({
                taskId: task.id,
                customId,
                taskName: task.name,
                type: 'advanced',
                message: 'Modelo novo: repo separado aprovado → Homolog QA (sem merge)',
                details: readiness.gate.reason || 'Repos separados: só aprovar; QA mergeia.',
              });
              setLogs([...newLogs]);
              continue;
            }

            if (readiness.primaryMr) {
              await mergeMRMutation.mutateAsync({
                ...buildCrActionContext({ task, mr: readiness.primaryMr }),
                mrIid: readiness.primaryMr.iid,
                projectPath: readiness.primaryMr.project_path,
                squash: readiness.squash,
                taskTitle: task.name,
                taskTags: task.tags,
                taskId: task.id,
                proofAttested: true,
              });
              advancedCount++;
              newLogs.push({
                taskId: task.id,
                customId,
                taskName: task.name,
                type: 'advanced',
                message: 'Modelo novo: MR mergeada (cr-ok) → Homolog QA',
                details: `Squash=${readiness.squash}. flex-platform: avança Homolog QA.`,
              });
            }
          } catch (err: any) {
            skippedCount++;
            newLogs.push({
              taskId: task.id,
              customId,
              taskName: task.name,
              type: 'skipped',
              message: `Modelo novo: erro isolado — ${err?.message || 'falha'}`,
            });
          }
          setLogs([...newLogs]);
          continue;
        }

        // Modelo antigo: avanço só com prova + diff (higiene já aplicada acima)
        const oldFlushDecision = canFlushAdvanceTask({
          proofAttested,
          allDiffsReviewed,
          mrCount: mrs.length,
          baseOk: true,
          synced: true,
          model: 'old',
          gateAllowed: true,
        });
        if (oldFlushDecision.action === 'skip') {
          skippedCount++;
          const checklistMsg = !proofAttested
            ? `Modelo antigo: ${PROOF_ATTESTATION_REASON}`
            : 'Modelo antigo: diff não revisado em todas as MRs';
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: 'Aguardando revisão humana (prova/diff)',
            details: `${checklistMsg} — conflitos, base e pipelines já estão OK.`,
          });
          setLogs([...newLogs]);
          continue;
        }

        let taskAdvanced = false;

        for (const mr of mrs) {
          const mrIid = mr.iid;
          const pipelineStatus = mr.pipeline?.status || mr.pipeline_status;

          if (pipelineCountsAsSuccess(pipelineStatus, mr.pipeline?.jobs)) {
            if (!isMixed || hasBackEndOk) {
              await approveMRMutation.mutateAsync({
                ...buildCrActionContext({ task, mr }),
                mrIid,
              });
              taskAdvanced = true;
            }
          }
        }

        if (taskAdvanced && (!isMixed || hasBackEndOk)) {
          await updateStatusMutation.mutateAsync({ taskId: task.id, status: 'qa' });
          await logCrAction({
            action: 'flush_advance',
            ...buildCrActionContext({ task }),
            taskId: task.id,
            taskCustomId: customId,
            taskName: task.name,
            detail: `Movida para QA (${mrs.length} MR(s))`,
          });
          advancedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'advanced',
            message: 'Aprovada e Movida para QA!',
            details: `Pipelines passaram com sucesso no GitLab (${mrs.length} MR(s)). MR(s) aprovado(s) e status alterado para QA.`,
          });
        } else if (isMixed && !hasBackEndOk) {
          skippedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: 'Ignorada: Tarefa Mista aguardando aprovação do Back-end.',
            details: 'Necessária a tag cr-back-end-ok antes de mover para QA.',
          });
        }
      } catch (err: any) {
        skippedCount++;
        newLogs.push({
          taskId: task.id,
          customId,
          taskName: task.name,
          type: 'skipped',
          message: `Erro ao processar: ${err?.message || 'Falha de comunicação'}`,
        });
      }

      setLogs([...newLogs]);
    }

    setStats({
      total: candidateTasks.length,
      advanced: advancedCount,
      retried: retriedCount,
      running: runningCount,
      returned: returnedCount,
      skipped: skippedCount,
    });

    setIsProcessing(false);
    setIsFinished(true);
    onSuccess();
  };

  const filteredLogs = logs.filter((log) => {
    if (logFilter === 'all') return true;
    return log.type === logFilter;
  });

  return (
    <div
      className="cr-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      data-testid="flush-modal"
    >
      <div className="cr-modal-panel bg-card border rounded-xl w-full max-w-5xl shadow-2xl overflow-hidden text-foreground flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 border-b border bg-muted/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-amber-500/20 border-amber-500/40 rounded-lg text-amber-400">
              <Zap className="w-5 h-5 fill-amber-400/30" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                Processador de Flush (Pipelines & Liberação em Lote)
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Verifica automaticamente tarefas 100%, dispara pipelines pendentes e move as concluídas para QA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Options Section */}
          {!isProcessing && (
            <div className="p-3 bg-muted/80 border rounded-lg flex items-center justify-between gap-3">
              <label
                htmlFor="run-pipelines-checkbox"
                className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-foreground"
              >
                <input
                  type="checkbox"
                  id="run-pipelines-checkbox"
                  data-testid="run-pipelines-checkbox"
                  checked={runPipelines}
                  onChange={(e) => setRunPipelines(e.target.checked)}
                  disabled={isProcessing}
                  className="w-4 h-4 rounded border bg-card text-amber-500 focus:ring-amber-500"
                />
                <span>Disparar/Reiniciar pipelines no GitLab (quando falhadas ou pendentes)</span>
              </label>
              {!runPipelines && (
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 border bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/70">
                  Sem disparo de pipelines
                </span>
              )}
            </div>
          )}

          {/* Pré-voo do checklist */}
          {!isProcessing && !isFinished && (
            <div
              className="p-3.5 bg-muted/60 border rounded-lg space-y-3 text-foreground"
              data-testid="flush-preflight"
            >
              <div className="flex items-center gap-2 font-semibold text-foreground text-xs">
                <Layers className="w-4 h-4 text-primary" />
                <span>
                  Pré-voo: {candidateTasks.length} em Code Review
                  {mrsByTask == null ? ' · carregando MRs…' : null}
                </span>
              </div>

              {preflightError && (
                <p
                  className="text-[11px] text-rose-800 dark:text-rose-300"
                  data-testid="flush-preflight-error"
                >
                  {preflightError}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className={PREFLIGHT_SUMMARY_READY} data-testid="flush-preflight-ready-count">
                  <span className={`${PREFLIGHT_SUMMARY_READY_LABEL} block uppercase text-[10px]`}>
                    Prontas p/ avançar
                  </span>
                  <strong className="text-base">{preflightSummary.ready}</strong>
                </div>
                <div className={PREFLIGHT_SUMMARY_AUTO} data-testid="flush-preflight-auto-count">
                  <span className={`${PREFLIGHT_SUMMARY_AUTO_LABEL} block uppercase text-[10px]`}>
                    Ações automáticas
                  </span>
                  <strong className="text-base">{preflightSummary.auto}</strong>
                </div>
                <div
                  className={PREFLIGHT_SUMMARY_BLOCKED}
                  data-testid="flush-preflight-blocked-count"
                >
                  <span className={`${PREFLIGHT_SUMMARY_BLOCKED_LABEL} block uppercase text-[10px]`}>
                    Só aguardando revisão
                  </span>
                  <strong className="text-base">{preflightSummary.blocked}</strong>
                </div>
                <div className={PREFLIGHT_SUMMARY_NEUTRAL}>
                  <span className={`${PREFLIGHT_SUMMARY_NEUTRAL_LABEL} block uppercase text-[10px]`}>
                    Carregando
                  </span>
                  <strong className="text-base">{preflightSummary.loading}</strong>
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                O Flush devolve automaticamente conflitos/base errada e dispara pipelines mesmo sem prova atestada.
                Apenas aprovar/mergear exige prova + diff revisado.
              </p>

              {sortedPreflightRows.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 border-t border pt-3">
                  <ul
                    className="lg:col-span-6 max-h-[42vh] overflow-y-auto space-y-1"
                    data-testid="flush-preflight-list"
                  >
                    {sortedPreflightRows.map((row) => {
                      const isSelected = row.taskId === inspectedTaskId;
                      const isExcluded = excludedTaskIds.has(row.taskId);
                      const hasToggle =
                        row.action.startsWith('auto_') || row.action === 'ready_to_advance';
                      return (
                        <li
                          key={row.taskId}
                          className={`flex items-center gap-2 text-[11px] rounded px-1.5 py-1 cursor-pointer border ${
                            isSelected
                              ? 'border-primary/50 bg-primary/5'
                              : 'border-transparent hover:bg-muted/50'
                          } ${isExcluded ? 'opacity-60' : ''}`}
                          data-testid={`flush-preflight-row-${row.taskId}`}
                          onClick={() => setInspectedTaskId(row.taskId)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setInspectedTaskId(row.taskId);
                            }
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          {hasToggle ? (
                            <input
                              type="checkbox"
                              checked={!isExcluded}
                              data-testid={`flush-toggle-task-${row.taskId}`}
                              onChange={(e) => {
                                e.stopPropagation();
                                toggleTaskExcluded(row.taskId);
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="w-3.5 h-3.5 shrink-0 rounded border"
                              aria-label={`Incluir ${row.customId || row.taskId} no Flush`}
                            />
                          ) : (
                            <span className="w-3.5 shrink-0" />
                          )}
                          <span className="truncate min-w-0 flex-1">
                            <span className="font-mono text-primary font-semibold">
                              {row.customId || row.taskId}
                            </span>{' '}
                            <span className="text-muted-foreground">{row.taskName}</span>
                          </span>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${preflightActionBadgeClass(row.action)}`}
                          >
                            {FLUSH_PREFLIGHT_ACTION_LABEL[row.action]}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="lg:col-span-6">
                    {inspectedRow ? (
                      <FlushTaskInspector
                        task={taskById[inspectedRow.taskId]}
                        row={inspectedRow}
                        mrs={inspectedMrs}
                        isExcluded={excludedTaskIds.has(inspectedRow.taskId)}
                        onToggleExclude={() => toggleTaskExcluded(inspectedRow.taskId)}
                        enabled={isOpen && Boolean(inspectedRow.taskId)}
                      />
                    ) : (
                      <div
                        className="border rounded-lg p-4 text-muted-foreground text-xs"
                        data-testid="flush-task-inspector"
                      >
                        Selecione uma tarefa na lista.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Progress / Processing State */}
          {isProcessing && (
            <div className="p-4 bg-primary/10 border-primary/30 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 font-semibold">
                  <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
                  <span>
                    Processando Flush ({progress.current} de {progress.total})
                  </span>
                </div>
                <span
                  className="font-mono text-blue-600 dark:text-blue-400 font-bold"
                  data-testid="flush-progress-percentage"
                >
                  {progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%
                </span>
              </div>

              {/* Progress Bar Track */}
              <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden border-primary/30">
                <div
                  className="bg-primary h-full transition-[width] duration-200 ease-[var(--ease-out)] rounded-full"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%`,
                  }}
                  data-testid="flush-progress-bar"
                />
              </div>

              {/* Current task being processed */}
              {progress.currentTaskName && (
                <p
                  className="text-[11px] text-muted-foreground font-mono truncate"
                  title={progress.currentTaskName}
                  data-testid="flush-current-task"
                >
                  Analisando: {progress.currentTaskName}
                </p>
              )}
            </div>
          )}

          {/* Stats Summary Bar */}
          {(isProcessing || isFinished || logs.length > 0) && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div
                className={`p-2.5 rounded-lg flex items-center gap-2 border ${PREFLIGHT_SUMMARY_READY}`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <div>
                  <span
                    className={`text-[10px] font-medium uppercase block ${PREFLIGHT_SUMMARY_READY_LABEL}`}
                  >
                    Movidas p/ QA
                  </span>
                  <strong className="text-base font-bold">{stats.advanced}</strong>
                </div>
              </div>

              <div
                className={`p-2.5 rounded-lg flex items-center gap-2 border ${PREFLIGHT_SUMMARY_BLOCKED}`}
              >
                <Play className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <div>
                  <span
                    className={`text-[10px] font-medium uppercase block ${PREFLIGHT_SUMMARY_BLOCKED_LABEL}`}
                  >
                    Pipelines Disparadas
                  </span>
                  <strong className="text-base font-bold">{stats.retried}</strong>
                </div>
              </div>

              <div
                className={`p-2.5 rounded-lg flex items-center gap-2 border ${PREFLIGHT_SUMMARY_AUTO}`}
              >
                <Clock className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                <div>
                  <span
                    className={`text-[10px] font-medium uppercase block ${PREFLIGHT_SUMMARY_AUTO_LABEL}`}
                  >
                    Em Execução
                  </span>
                  <strong className="text-base font-bold">{stats.running}</strong>
                </div>
              </div>

              <div
                className={`p-2.5 rounded-lg flex items-center gap-2 border ${PREFLIGHT_SUMMARY_NEUTRAL}`}
              >
                <ShieldAlert className="w-4 h-4 text-muted-foreground shrink-0" />
                <div>
                  <span
                    className={`text-[10px] font-medium uppercase block ${PREFLIGHT_SUMMARY_NEUTRAL_LABEL}`}
                  >
                    Com Pendências
                  </span>
                  <strong className="text-base font-bold">{stats.skipped}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Log Section */}
          {logs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border pb-1.5">
                <span className="font-semibold text-foreground text-xs">Histórico da Execução:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLogFilter('all')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'all' ? 'bg-accent text-white' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Todos ({logs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('advanced')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'advanced' ? 'bg-emerald-800 text-emerald-200' : 'text-muted-foreground hover:text-emerald-300'
                    }`}
                  >
                    QA ({stats.advanced})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('retried')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'retried' ? 'bg-amber-800 text-amber-200' : 'text-muted-foreground hover:text-amber-300'
                    }`}
                  >
                    Disparadas ({stats.retried})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('skipped')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'skipped' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Pendentes ({stats.skipped})
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {filteredLogs.map((log, idx) => {
                  const badgeClass = flushLogBadgeClass(log.type);

                  return (
                    <div
                      key={idx}
                      className="p-2 bg-muted/60 border/80 rounded flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-primary shrink-0">
                            {log.customId || log.taskId}
                          </span>
                          <span className="font-medium text-foreground truncate">{log.taskName}</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{log.message}</p>
                        {log.details && (
                          <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{log.details}</p>
                        )}
                      </div>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${badgeClass}`}>
                        {log.type === 'advanced' && 'Movida QA'}
                        {log.type === 'retried' && 'Pipeline Disparada'}
                        {log.type === 'running' && 'Em Andamento'}
                        {log.type === 'skipped' && 'Ignorada'}
                        {log.type === 'returned' && 'Devolvida'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border bg-muted/50 flex items-center justify-between gap-3 min-w-0">
          <span
            className="min-w-0 flex-1 text-xs text-muted-foreground font-mono truncate"
            data-testid="flush-footer-summary"
          >
            {preflightSummary.ready} prontas p/ avançar
            {preflightSummary.auto > 0 ? ` · ${preflightSummary.auto} ações automáticas` : ''}
            {preflightSummary.blocked > 0
              ? ` · ${preflightSummary.blocked} aguardando revisão`
              : ''}
            {excludedTaskIds.size > 0 ? ` · ${excludedTaskIds.size} pulada(s) manualmente` : ''}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="px-3.5 py-1.5 rounded-lg bg-muted hover:bg-accent text-foreground transition-colors font-medium whitespace-nowrap shrink-0"
            >
              {isFinished ? 'Fechar' : 'Cancelar'}
            </button>

            <span
              className="inline-flex"
              title={
                isProcessing
                  ? 'Flush em andamento…'
                  : candidateTasks.length === 0
                    ? 'Nenhuma tarefa candidata para flush'
                    : undefined
              }
            >
              <button
                type="button"
                onClick={handleStartFlush}
                disabled={isProcessing || candidateTasks.length === 0}
                title={
                  isProcessing
                    ? 'Flush em andamento…'
                    : candidateTasks.length === 0
                      ? 'Nenhuma tarefa candidata para flush'
                      : undefined
                }
                data-testid="start-flush-btn"
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-2 transition-colors shadow-lg shadow-amber-600/20 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span className="whitespace-nowrap">Processando Flush...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5 fill-white shrink-0" />
                    <span className="whitespace-nowrap">
                      {isFinished ? 'Executar Novamente' : 'Iniciar Flush'}
                    </span>
                  </>
                )}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
