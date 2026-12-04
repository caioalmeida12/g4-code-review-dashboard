import React, { useEffect, useMemo, useState } from 'react';
import { useTasks } from '../../hooks/entities/useTasks';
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
import { listWrongBaseBranches } from '../../utils/baseClassification';
import { mismatchToReturnReason } from '../../utils/mergePolicy';
import { isProofAttestedInSession } from '../../utils/proofAttestationSession';
import { areAllMrsDiffReviewedInSession } from '../../utils/diffReviewSession';
import { canFlushAdvanceTask } from '../../utils/canFlushAdvanceTask';
import { PROOF_ATTESTATION_REASON } from '../../utils/proofAttestation';
import {
  classifyFlushChecklistStatus,
  summarizeFlushChecklistPreflight,
  FLUSH_CHECKLIST_STATUS_LABEL,
  type FlushChecklistStatus,
} from '../../utils/flushChecklistPreflight';
import { buildCrActionContext } from '../../utils/crActionContext';
import { logCrAction } from '../../utils/logCrAction';
import { Zap, X, Loader2, CheckCircle2, Play, Layers, Clock, ShieldAlert } from 'lucide-react';

interface FlushModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export interface FlushLogEntry {
  taskId: string;
  customId?: string;
  taskName: string;
  type: 'advanced' | 'retried' | 'running' | 'skipped';
  message: string;
  details?: string;
}

interface FlushPreflightRow {
  taskId: string;
  customId?: string;
  taskName: string;
  status: FlushChecklistStatus;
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
    skipped: 0,
  });
  /** null = ainda carregando; map taskId → iids */
  const [mrIidsByTask, setMrIidsByTask] = useState<Record<string, number[]> | null>(null);
  const [preflightError, setPreflightError] = useState<string | null>(null);

  const approveMRMutation = useApproveMR();
  const mergeMRMutation = useMergeMR();
  const updateStatusMutation = useUpdateTaskStatus();
  const retryPipelineMutation = useRetryMRPipeline();
  const returnToCorrectionMutation = useReturnToCorrectionForConflict();
  const returnWithReasonMutation = useReturnWithReason();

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
      setMrIidsByTask(null);
      setPreflightError(null);
      return;
    }

    let cancelled = false;
    setMrIidsByTask(null);
    setPreflightError(null);

    const load = async () => {
      try {
        const entries = await Promise.all(
          candidateTasks.map(async (task) => {
            const res = await fetch(`/api/gitlab/tasks/${task.id}/mrs`);
            if (!res.ok) throw new Error(`Falha ao obter MRs de ${task.custom_id || task.id}`);
            const mrs: Array<{ iid?: number }> = await res.json();
            const iids = (mrs || [])
              .map((mr) => Number(mr.iid))
              .filter((iid) => Number.isFinite(iid));
            return [task.id, iids] as const;
          }),
        );
        if (cancelled) return;
        setMrIidsByTask(Object.fromEntries(entries));
      } catch (err: any) {
        if (cancelled) return;
        setPreflightError(err?.message || 'Falha ao carregar pré-voo do Flush');
        setMrIidsByTask({});
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, candidateTasks]);

  const preflightRows: FlushPreflightRow[] = useMemo(() => {
    return candidateTasks.map((task) => {
      const mrIids = mrIidsByTask ? mrIidsByTask[task.id] ?? [] : null;
      const proofAttested = isProofAttestedInSession(task.id);
      const allDiffsReviewed =
        mrIids != null && areAllMrsDiffReviewedInSession(task.id, mrIids);
      return {
        taskId: task.id,
        customId: task.custom_id || undefined,
        taskName: task.name,
        status: classifyFlushChecklistStatus({
          proofAttested,
          mrIids,
          allDiffsReviewed,
        }),
      };
    });
  }, [candidateTasks, mrIidsByTask]);

  const preflightSummary = useMemo(
    () => summarizeFlushChecklistPreflight(preflightRows.map((r) => r.status)),
    [preflightRows],
  );

  if (!isOpen) return null;

  const handleStartFlush = async () => {
    setIsProcessing(true);
    setIsFinished(false);
    setLogs([]);
    const newLogs: FlushLogEntry[] = [];
    let advancedCount = 0;
    let retriedCount = 0;
    let runningCount = 0;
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
        const proofAttested = isProofAttestedInSession(task.id);
        const allDiffsReviewed = areAllMrsDiffReviewedInSession(task.id, mrIids);

        if (crModel === 'new') {
          try {
            const readiness = evaluateTaskMergeReadiness(task, mrs, null, true);
            const flushDecision = canFlushAdvanceTask({
              proofAttested,
              allDiffsReviewed,
              mrCount: mrs.length,
              baseOk: readiness.baseOk,
              synced: readiness.synced,
              model: 'new',
              gateAllowed: readiness.gate.allowed,
              approveOnly: readiness.gate.approveOnly === true,
            });

            if (flushDecision.action === 'skip') {
              skippedCount++;
              const checklistMsg =
                flushDecision.reason === 'checklist_incomplete'
                  ? !proofAttested
                    ? `Modelo novo: ${PROOF_ATTESTATION_REASON}`
                    : 'Modelo novo: diff não revisado em todas as MRs'
                  : flushDecision.reason === 'gate_blocked'
                    ? `Modelo novo: merge bloqueado — ${readiness.gate.reason}`
                    : 'Modelo novo: ignorada';
              newLogs.push({
                taskId: task.id,
                customId,
                taskName: task.name,
                type: 'skipped',
                message: checklistMsg,
                details:
                  flushDecision.reason === 'checklist_incomplete'
                    ? 'Abra a task, complete o checklist (prova + diff em todas as MRs) e rode o flush de novo.'
                    : undefined,
              });
              setLogs([...newLogs]);
              continue;
            }

            if (flushDecision.action === 'auto_return') {
              const reasonId =
                mismatchToReturnReason(readiness.baseMismatch) ||
                (!readiness.synced ? 'mr_not_synced' : 'other');
              const wrongBases = listWrongBaseBranches(task.name, mrs);
              await returnWithReasonMutation.mutateAsync({
                ...buildCrActionContext({ task }),
                taskId: task.id,
                reasonId,
                wrongBases,
              });
              skippedCount++;
              newLogs.push({
                taskId: task.id,
                customId,
                taskName: task.name,
                type: 'skipped',
                message: `Modelo novo: devolvida (${reasonId})`,
                details: readiness.gate.reason || 'Base/sync inválidos — lote continua',
              });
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

        // Modelo antigo: checklist (prova + diff) antes de avançar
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
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: !proofAttested
              ? `Modelo antigo: ${PROOF_ATTESTATION_REASON}`
              : 'Modelo antigo: diff não revisado em todas as MRs',
            details:
              'Abra a task, complete o checklist (prova + diff em todas as MRs) e rode o flush de novo.',
          });
          setLogs([...newLogs]);
          continue;
        }

        // Checa se há MRs com conflito de merge
        const conflictingMRs: ConflictingMRInfo[] = mrs
          .filter(
            (mr) =>
              Boolean(mr.has_conflicts) ||
              mr.merge_status === 'cannot_be_merged' ||
              mr.detailed_merge_status === 'conflict'
          )
          .map((mr) => ({
            mrIid: mr.iid ?? mr.id,
            mrTitle: mr.title,
            projectName: mr.project_path,
            targetBranch: mr.target_branch,
          }));

        if (conflictingMRs.length > 0 || task.has_conflicts) {
          await returnToCorrectionMutation.mutateAsync({
            ...buildCrActionContext({ task }),
            taskId: task.id,
            conflictingMRs: conflictingMRs.length > 0 ? conflictingMRs : undefined,
          });
          skippedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: 'Retornada para Correção (Conflito de Merge)',
            details: 'Tag cr-front-end-corrigir adicionada, status alterado para "em correção" e comentário publicado no ClickUp.',
          });
          setLogs([...newLogs]);
          continue;
        }

        let taskRetried = false;
        let taskAdvanced = false;
        let taskRunning = false;
        let retriedMRCount = 0;

        for (const mr of mrs) {
          const mrIid = mr.iid;
          const pipelineStatus = mr.pipeline?.status || mr.pipeline_status;

          if (pipelineStatus === 'success') {
            if (!isMixed || hasBackEndOk) {
              await approveMRMutation.mutateAsync({
                ...buildCrActionContext({ task, mr }),
                mrIid,
              });
              taskAdvanced = true;
            }
          } else if (pipelineStatus === 'running' || pipelineStatus === 'pending') {
            taskRunning = true;
          } else {
            // Pipeline falhada, cancelada ou não rodou -> Acionar/Reiniciar Pipeline no GitLab (se ativado)
            if (runPipelines) {
              await retryPipelineMutation.mutateAsync({
                ...buildCrActionContext({ task, mr }),
                mrIid,
                projectPath: mr.project_path,
              });
              taskRetried = true;
              retriedMRCount++;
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
        } else if (taskRetried) {
          retriedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'retried',
            message: `Pipeline acionada/reiniciada em ${retriedMRCount} MR(s) no GitLab.`,
            details: 'A pipeline de um ou mais MRs não havia rodado ou falhou. Requisição de retry/execução enviada.',
          });
        } else if (taskRunning) {
          runningCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'running',
            message: 'Pipeline em andamento.',
            details: 'Aguardando a conclusão da pipeline no GitLab.',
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
        } else if (!runPipelines && !taskAdvanced && !taskRunning) {
          skippedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: 'Ignorada: Pipeline não executada (disparo de pipelines desativado).',
            details: 'A opção "Disparar/Reiniciar pipelines no GitLab" estava desativada.',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200"
      data-testid="flush-modal"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="p-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-amber-500/20 border border-amber-500/40 rounded-lg text-amber-400">
              <Zap className="w-5 h-5 fill-amber-400/30" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                Processador de Flush (Pipelines & Liberação em Lote)
              </h2>
              <p className="text-[11px] text-slate-400">
                Verifica automaticamente tarefas 100%, dispara pipelines pendentes e move as concluídas para QA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Options Section */}
          {!isProcessing && (
            <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-lg flex items-center justify-between gap-3">
              <label
                htmlFor="run-pipelines-checkbox"
                className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-slate-200"
              >
                <input
                  type="checkbox"
                  id="run-pipelines-checkbox"
                  data-testid="run-pipelines-checkbox"
                  checked={runPipelines}
                  onChange={(e) => setRunPipelines(e.target.checked)}
                  disabled={isProcessing}
                  className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500"
                />
                <span>Disparar/Reiniciar pipelines no GitLab (quando falhadas ou pendentes)</span>
              </label>
              {!runPipelines && (
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-950 text-amber-300 border border-amber-800 shrink-0">
                  Sem disparo de pipelines
                </span>
              )}
            </div>
          )}

          {/* Pré-voo do checklist */}
          {!isProcessing && !isFinished && (
            <div
              className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-lg space-y-3 text-slate-300"
              data-testid="flush-preflight"
            >
              <div className="flex items-center gap-2 font-semibold text-slate-200 text-xs">
                <Layers className="w-4 h-4 text-blue-400" />
                <span>
                  Pré-voo: {candidateTasks.length} em Code Review
                  {mrIidsByTask == null ? ' · carregando MRs…' : null}
                </span>
              </div>

              {preflightError && (
                <p className="text-[11px] text-rose-300" data-testid="flush-preflight-error">
                  {preflightError}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <div
                  className="rounded border border-emerald-800/60 bg-emerald-950/40 px-2 py-1.5"
                  data-testid="flush-preflight-ready-count"
                >
                  <span className="text-emerald-400 block uppercase text-[10px]">Checklist ok</span>
                  <strong className="text-emerald-200 text-base">{preflightSummary.ready}</strong>
                </div>
                <div
                  className="rounded border border-amber-800/60 bg-amber-950/40 px-2 py-1.5"
                  data-testid="flush-preflight-blocked-count"
                >
                  <span className="text-amber-400 block uppercase text-[10px]">Vão ser ignoradas</span>
                  <strong className="text-amber-200 text-base">{preflightSummary.blocked}</strong>
                </div>
                <div className="rounded border border-slate-700 bg-slate-900/60 px-2 py-1.5">
                  <span className="text-slate-400 block uppercase text-[10px]">Carregando</span>
                  <strong className="text-slate-200 text-base">{preflightSummary.loading}</strong>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                O lote só avança/mergeia tasks com prova + diff em todas as MRs. Complete o checklist no detalhe e abra o Flush de novo.
              </p>

              {preflightRows.length > 0 && (
                <ul
                  className="max-h-40 overflow-y-auto space-y-1 border-t border-slate-800 pt-2"
                  data-testid="flush-preflight-list"
                >
                  {preflightRows.map((row) => {
                    let badge =
                      'bg-slate-800 text-slate-300 border-slate-700';
                    if (row.status === 'ready') {
                      badge = 'bg-emerald-950 text-emerald-300 border-emerald-800';
                    } else if (row.status === 'loading') {
                      badge = 'bg-blue-950 text-blue-300 border-blue-800';
                    } else {
                      badge = 'bg-amber-950 text-amber-300 border-amber-800';
                    }
                    return (
                      <li
                        key={row.taskId}
                        className="flex items-center justify-between gap-2 text-[11px]"
                        data-testid={`flush-preflight-row-${row.taskId}`}
                      >
                        <span className="truncate min-w-0">
                          <span className="font-mono text-blue-400 font-semibold">
                            {row.customId || row.taskId}
                          </span>{' '}
                          <span className="text-slate-400">{row.taskName}</span>
                        </span>
                        <span
                          className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${badge}`}
                        >
                          {FLUSH_CHECKLIST_STATUS_LABEL[row.status]}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Progress / Processing State */}
          {isProcessing && (
            <div className="p-4 bg-blue-950/40 border border-blue-800/80 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-blue-200 font-semibold">
                  <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
                  <span>
                    Processando Flush ({progress.current} de {progress.total})
                  </span>
                </div>
                <span
                  className="font-mono text-blue-300 font-bold"
                  data-testid="flush-progress-percentage"
                >
                  {progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%
                </span>
              </div>

              {/* Progress Bar Track */}
              <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden border border-blue-900/60">
                <div
                  className="bg-gradient-to-r from-blue-600 via-cyan-400 to-emerald-500 h-full transition-all duration-300 rounded-full"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%`,
                  }}
                  data-testid="flush-progress-bar"
                />
              </div>

              {/* Current task being processed */}
              {progress.currentTaskName && (
                <p
                  className="text-[11px] text-slate-400 font-mono truncate"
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
              <div className="p-2.5 bg-emerald-950/50 border border-emerald-800/60 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-emerald-400 font-medium uppercase block">Movidas p/ QA</span>
                  <strong className="text-base text-emerald-200 font-bold">{stats.advanced}</strong>
                </div>
              </div>

              <div className="p-2.5 bg-amber-950/50 border border-amber-800/60 rounded-lg flex items-center gap-2">
                <Play className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-amber-400 font-medium uppercase block">Pipelines Disparadas</span>
                  <strong className="text-base text-amber-200 font-bold">{stats.retried}</strong>
                </div>
              </div>

              <div className="p-2.5 bg-blue-950/50 border border-blue-800/60 rounded-lg flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-blue-400 font-medium uppercase block">Em Execução</span>
                  <strong className="text-base text-blue-200 font-bold">{stats.running}</strong>
                </div>
              </div>

              <div className="p-2.5 bg-slate-800/60 border border-slate-700/60 rounded-lg flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-slate-400 font-medium uppercase block">Com Pendências</span>
                  <strong className="text-base text-slate-200 font-bold">{stats.skipped}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Log Section */}
          {logs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span className="font-semibold text-slate-300 text-xs">Histórico da Execução:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLogFilter('all')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'all' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Todos ({logs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('advanced')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'advanced' ? 'bg-emerald-800 text-emerald-200' : 'text-slate-400 hover:text-emerald-300'
                    }`}
                  >
                    QA ({stats.advanced})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('retried')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'retried' ? 'bg-amber-800 text-amber-200' : 'text-slate-400 hover:text-amber-300'
                    }`}
                  >
                    Disparadas ({stats.retried})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('skipped')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'skipped' ? 'bg-slate-800 text-slate-300' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Pendentes ({stats.skipped})
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {filteredLogs.map((log, idx) => {
                  let badgeClass = 'bg-slate-800 text-slate-300 border-slate-700';
                  if (log.type === 'advanced') badgeClass = 'bg-emerald-950 text-emerald-300 border-emerald-800';
                  if (log.type === 'retried') badgeClass = 'bg-amber-950 text-amber-300 border-amber-800';
                  if (log.type === 'running') badgeClass = 'bg-blue-950 text-blue-300 border-blue-800';

                  return (
                    <div
                      key={idx}
                      className="p-2 bg-slate-950/60 border border-slate-800/80 rounded flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-blue-400 shrink-0">
                            {log.customId || log.taskId}
                          </span>
                          <span className="font-medium text-slate-200 truncate">{log.taskName}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{log.message}</p>
                        {log.details && (
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">{log.details}</p>
                        )}
                      </div>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${badgeClass}`}>
                        {log.type === 'advanced' && 'Movida QA'}
                        {log.type === 'retried' && 'Pipeline Disparada'}
                        {log.type === 'running' && 'Em Andamento'}
                        {log.type === 'skipped' && 'Ignorada'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between">
          <span className="text-[11px] text-slate-400 font-mono" data-testid="flush-footer-summary">
            {preflightSummary.ready} com checklist ok
            {preflightSummary.blocked > 0
              ? ` · ${preflightSummary.blocked} serão ignoradas`
              : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors font-medium"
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
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-2 transition-colors shadow-lg shadow-amber-600/20 disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processando Flush...
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5 fill-white" />
                    {isFinished ? 'Executar Novamente' : 'Iniciar Flush'}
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
