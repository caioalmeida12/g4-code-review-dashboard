import React, { useState, useEffect, useRef } from 'react';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { useTasks } from '../../hooks/entities/useTasks';
import { useTaskMRs } from '../../hooks/entities/useMRs';
import {
  useApproveMR,
  useMergeMR,
  useReturnWithReason,
} from '../../hooks/entities/useCRActions';
import { MRList } from '../mr/MRList';
import { MRDiffViewer } from '../mr/MRDiffViewer';
import { PipelineViewer } from '../pipeline/PipelineViewer';
import { ActivityAppBreakdown } from '../activity/ActivityAppBreakdown';
import { buildCrActionContext } from '../../utils/crActionContext';
import {
  ReviewChecklist,
  type OtherReviewActionId,
} from '../actions/ReviewChecklist';
import {
  getMRProjectName,
  getNextMrIid,
  isFlexPlatformMr,
  isFrontendMR,
} from '../../utils/mrUtils';
import { resolveEffectiveCrModel } from '../../utils/crModel';
import { evaluateTaskMergeReadiness } from '../../utils/newModelGates';
import { mismatchToReturnReason, type ReturnReasonId } from '../../utils/mergePolicy';
import {
  isProofAttestedInSession,
  setProofAttestedInSession,
} from '../../utils/proofAttestationSession';
import {
  isDiffReviewedInSession,
  setDiffReviewedInSession,
} from '../../utils/diffReviewSession';
import {
  resolveReviewIntention,
  type ReviewPrimaryActionId,
} from '../../utils/resolveReviewIntention';
import {
  User,
  Tag,
  FileText,
  ArrowLeft,
  GitPullRequest,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
} from 'lucide-react';

interface TaskDetailPanelProps {
  onOpenApproveModal?: (
    taskId: string,
    customId?: string,
    mrIid?: number,
    withoutAdvancing?: boolean,
    slimConfirm?: boolean,
  ) => void;
  onOpenCorrectionModal?: (taskId: string, customId?: string, mrIid?: number) => void;
  onOpenDevolverModal?: (taskId: string, customId?: string, reasonId?: ReturnReasonId) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

function buildOtherActionIds(
  primaryId: ReviewPrimaryActionId,
  model: 'old' | 'new',
  hasClickUp: boolean,
): OtherReviewActionId[] {
  const ids: OtherReviewActionId[] = ['return_generic'];
  if (model === 'old') {
    if (primaryId !== 'approve_without_advancing') ids.push('approve_without_advancing');
    if (primaryId !== 'approve_move_qa' && primaryId !== 'approve_keep_cr') {
      ids.push('approve_move_qa');
    }
  } else if (primaryId !== 'merge') {
    ids.push('merge');
  }
  if (hasClickUp) ids.push('open_clickup');
  return ids;
}

export const TaskDetailPanel: React.FC<TaskDetailPanelProps> = ({
  onOpenApproveModal,
  onOpenCorrectionModal,
  onOpenDevolverModal,
  isExpanded,
  onToggleExpand,
}) => {
  const { taskId, status, search, mrId, setMrId } = useTaskUrlParams();
  const { tasks } = useTasks({ status, search });
  const { mrs: taskMrs, isFetching: isMRsFetching } = useTaskMRs(taskId);
  const [activeTab, setActiveTab] = useState<'details' | 'diff' | 'pipeline'>('details');
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [proofAttested, setProofAttested] = useState(false);
  const [proofNotFound, setProofNotFound] = useState(false);
  const [diffReviewed, setDiffReviewed] = useState(false);
  const [checklistDockOpen, setChecklistDockOpen] = useState(false);
  const mergeMRMutation = useMergeMR();
  const approveMRMutation = useApproveMR();
  const returnWithReasonMutation = useReturnWithReason();

  const selectedTask = tasks.find((t) => t.id === taskId || t.custom_id === taskId);
  const isValidMrId = Boolean(mrId) && mrId !== 'undefined';

  const prevTaskIdRef = useRef<string>(taskId);

  // Reseta mrId quando o usuário navega para outra tarefa na listagem lateral
  useEffect(() => {
    if (prevTaskIdRef.current && prevTaskIdRef.current !== taskId) {
      setMrId('');
    }
    prevTaskIdRef.current = taskId;
    setProofAttested(taskId ? isProofAttestedInSession(taskId) : false);
    setProofNotFound(false);
    setMergeError(null);
  }, [taskId, setMrId]);

  // Quando mrId muda na URL, ativa automaticamente a aba do Diff se mrId estiver preenchido
  useEffect(() => {
    if (isValidMrId) {
      setActiveTab('diff');
    } else {
      setActiveTab('details');
    }
  }, [mrId, isValidMrId]);

  // Diff/Pipeline: checklist recolhido no dock; Detalhes: painel inline.
  useEffect(() => {
    setChecklistDockOpen(false);
  }, [activeTab, taskId]);

  const rawNumericIidEarly = isValidMrId ? Number(mrId) : null;
  const numericMrIidEarly =
    rawNumericIidEarly !== null && !isNaN(rawNumericIidEarly) ? rawNumericIidEarly : null;
  const effectiveMrIidForSession =
    numericMrIidEarly ??
    (taskMrs[0]?.iid != null ? Number(taskMrs[0].iid) : null);

  // Diff por MR: reidrata ao trocar MR (prova permanece por task)
  useEffect(() => {
    if (!taskId || effectiveMrIidForSession == null) {
      setDiffReviewed(false);
      return;
    }
    setDiffReviewed(isDiffReviewedInSession(taskId, effectiveMrIidForSession));
  }, [taskId, effectiveMrIidForSession]);

  if (!taskId || !selectedTask) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center text-slate-500 bg-slate-900 border border-slate-800 rounded-lg">
        Selecione uma tarefa na tabela para ver os detalhes e Merge Requests.
      </div>
    );
  }

  const rawNumericIid = isValidMrId ? Number(mrId) : null;
  const numericMrIid = rawNumericIid !== null && !isNaN(rawNumericIid) ? rawNumericIid : null;
  const effectiveMrIid =
    numericMrIid ?? (taskMrs[0]?.iid != null ? Number(taskMrs[0].iid) : null);

  const selectedMr = taskMrs.find((m) => m.iid === numericMrIid) || taskMrs[0];
  const selectedMrIsFrontend = selectedMr ? isFrontendMR(selectedMr) : true;
  const selectedMrProjectName = selectedMr ? getMRProjectName(selectedMr) : '';
  const mrPipelineStatus = selectedMr?.pipeline?.status;
  const crModel = resolveEffectiveCrModel(selectedTask.tags, taskMrs);
  const mergeReadiness = evaluateTaskMergeReadiness(
    selectedTask,
    taskMrs,
    numericMrIid,
    proofAttested,
  );

  const isMixed = Boolean(
    selectedTask.is_mixed ||
      selectedTask.touches_backend ||
      selectedTask.tags?.some((t) => t.name.toLowerCase().includes('back')),
  );
  const hasBackEndOk = Boolean(
    selectedTask.has_back_ok ||
      selectedTask.tags?.some((t) => {
        const tagLower = t.name.toLowerCase().trim();
        return (
          tagLower === 'cr-back-end-ok' ||
          tagLower === 'cr-backend-ok' ||
          tagLower === 'cr-back-ok'
        );
      }),
  );

  const intention = resolveReviewIntention({
    model: crModel,
    hasMr: taskMrs.length > 0,
    mrsLoading: isMRsFetching && taskMrs.length === 0,
    baseOk: mergeReadiness.baseOk,
    proofAttested,
    proofNotFound,
    diffReviewed,
    pipelineOk: mergeReadiness.pipelineOk,
    discussionsResolved: mergeReadiness.discussionsResolved,
    synced: mergeReadiness.synced,
    isMixed,
    hasBackEndOk,
    isFlexPlatformPrimary: isFlexPlatformMr(mergeReadiness.primaryMr),
  });

  const handleProofAttestedChange = (value: boolean) => {
    setProofAttestedInSession(selectedTask.id, value);
    setProofAttested(value);
  };

  const handleDiffReviewedChange = (value: boolean) => {
    if (effectiveMrIid != null) {
      setDiffReviewedInSession(selectedTask.id, effectiveMrIid, value);
    }
    setDiffReviewed(value);
  };

  const handleMergeClick = async () => {
    setMergeError(null);
    if (!mergeReadiness.primaryMr) {
      setMergeError('Nenhum MR disponível para merge');
      setChecklistDockOpen(true);
      return;
    }
    if (!proofAttested) {
      setMergeError('Marque "Vi a prova na task" antes de mergear');
      setChecklistDockOpen(true);
      return;
    }
    if (!mergeReadiness.gate.allowed) {
      setMergeError(mergeReadiness.gate.reason || 'Merge bloqueado pelos gates');
      setChecklistDockOpen(true);
      return;
    }
    try {
      const primary = mergeReadiness.primaryMr;
      await mergeMRMutation.mutateAsync({
        ...buildCrActionContext({ task: selectedTask, mr: primary }),
        mrIid: primary.iid,
        projectPath: primary.project_path,
        squash: mergeReadiness.squash,
        taskTitle: selectedTask.name,
        taskTags: selectedTask.tags,
        taskId: selectedTask.id,
        proofAttested: true,
      });
      // Híbrido: após merge do flex-platform, aprovar (sem merge) os MRs legados.
      if (isFlexPlatformMr(primary)) {
        const siblings = taskMrs.filter(
          (m) => m.iid != null && m.iid !== primary.iid && !isFlexPlatformMr(m),
        );
        for (const m of siblings) {
          await approveMRMutation
            .mutateAsync({
              ...buildCrActionContext({ task: selectedTask, mr: m }),
              mrIid: m.iid,
              projectPath: m.project_path,
              taskId: selectedTask.id,
            })
            .catch((err) => {
              console.warn(
                '[CR-WEB] Falha ao aprovar MR legado após merge do platform:',
                err?.message || err,
              );
            });
        }
      }
    } catch (err: any) {
      setMergeError(err?.message || 'Falha ao mergear');
      setChecklistDockOpen(true);
    }
  };

  const handleDevolverClick = (reasonOverride?: ReturnReasonId) => {
    const reason =
      reasonOverride ||
      mismatchToReturnReason(mergeReadiness.baseMismatch) ||
      (!mergeReadiness.synced ? 'mr_not_synced' : 'other');
    onOpenDevolverModal?.(
      selectedTask.id,
      selectedTask.custom_id || undefined,
      reason as ReturnReasonId,
    );
  };

  const openApprove = (withoutAdvancing: boolean, slim: boolean) => {
    onOpenApproveModal?.(
      selectedTask.id,
      selectedTask.custom_id || undefined,
      effectiveMrIid ?? undefined,
      withoutAdvancing,
      slim,
    );
  };

  const handlePrimaryAction = async (id: ReviewPrimaryActionId) => {
    setMergeError(null);
    if (id === 'return_base') {
      handleDevolverClick(
        mismatchToReturnReason(mergeReadiness.baseMismatch) || 'feature_wrong_base',
      );
      return;
    }
    if (id === 'return_missing_proof') {
      try {
        await returnWithReasonMutation.mutateAsync({
          ...buildCrActionContext({ task: selectedTask }),
          taskId: selectedTask.id,
          reasonId: 'missing_proof',
        });
      } catch (err: any) {
        setMergeError(err?.message || 'Falha ao devolver pedindo prova');
      }
      return;
    }
    if (id === 'return_pipeline') {
      handleDevolverClick('other');
      return;
    }
    if (id === 'merge') {
      await handleMergeClick();
      return;
    }
    if (id === 'approve_without_advancing') {
      openApprove(true, true);
      return;
    }
    if (id === 'approve_keep_cr' || id === 'approve_move_qa') {
      openApprove(false, true);
    }
  };

  const handleOtherAction = (id: OtherReviewActionId) => {
    if (id === 'open_clickup' && selectedTask.url) {
      window.open(selectedTask.url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (id === 'return_generic') {
      if (crModel === 'new') handleDevolverClick();
      else {
        onOpenCorrectionModal?.(
          selectedTask.id,
          selectedTask.custom_id || undefined,
          effectiveMrIid ?? undefined,
        );
      }
      return;
    }
    if (id === 'approve_without_advancing') {
      openApprove(true, false);
      return;
    }
    if (id === 'approve_move_qa') {
      openApprove(false, false);
      return;
    }
    if (id === 'merge') {
      void handleMergeClick();
    }
  };

  let pipelineTabClass = 'bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700/50';
  let PipelineTabIcon = Activity;

  if (mrPipelineStatus === 'success') {
    PipelineTabIcon = CheckCircle2;
    pipelineTabClass =
      activeTab === 'pipeline'
        ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 font-semibold'
        : 'bg-emerald-950/70 hover:bg-emerald-900/90 text-emerald-300 border border-emerald-700/60 font-semibold';
  } else if (mrPipelineStatus === 'failed') {
    PipelineTabIcon = XCircle;
    pipelineTabClass =
      activeTab === 'pipeline'
        ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30 font-semibold'
        : 'bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-700/80 font-bold animate-pulse';
  } else if (mrPipelineStatus === 'running') {
    PipelineTabIcon = Clock;
    pipelineTabClass =
      activeTab === 'pipeline'
        ? 'bg-amber-600 text-white shadow-sm shadow-amber-600/30 font-semibold'
        : 'bg-amber-950/70 hover:bg-amber-900/90 text-amber-300 border border-amber-700/60 font-semibold';
  } else {
    pipelineTabClass =
      activeTab === 'pipeline'
        ? 'bg-blue-600 text-white shadow-sm'
        : 'bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700/50';
  }

  const otherActionIds = buildOtherActionIds(
    intention.primary.id,
    crModel,
    Boolean(selectedTask.url),
  );
  const checklistSharedProps = {
    intention,
    taskId: selectedTask.id,
    taskUrl: selectedTask.url,
    proofAttested,
    proofNotFound,
    diffReviewed,
    onProofAttestedChange: handleProofAttestedChange,
    onProofNotFoundChange: setProofNotFound,
    onDiffReviewedChange: handleDiffReviewedChange,
    onPrimaryAction: (id: ReviewPrimaryActionId) => {
      void handlePrimaryAction(id);
    },
    onOtherAction: handleOtherAction,
    primaryPending: mergeMRMutation.isPending || returnWithReasonMutation.isPending,
    otherActionIds,
  };
  const readingMr =
    (activeTab === 'diff' || activeTab === 'pipeline') && Boolean(numericMrIid);

  return (
    <div
      className="h-full flex flex-col bg-slate-900 border border-slate-800 rounded-lg overflow-hidden"
      data-testid="task-detail-panel"
    >
      {/* Header */}
      <div className="p-4 border-b border-slate-800 bg-slate-950/40 relative">
        {/* Top Loading Progress Line */}
        {isMRsFetching && (
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-blue-600 via-cyan-400 to-indigo-600 animate-pulse z-10" />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-blue-400">
              {selectedTask.custom_id || selectedTask.id}
            </span>
            {isMRsFetching && (
              <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin" />
            )}
            {isValidMrId && numericMrIid && (
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                  selectedMrIsFrontend
                    ? 'bg-blue-950 text-blue-300 border-blue-800/60'
                    : 'bg-purple-950 text-purple-300 border-purple-700/60'
                }`}
              >
                MR #{numericMrIid}
                {selectedMrProjectName ? ` (${selectedMrProjectName})` : ''}
              </span>
            )}
          </div>

          {isValidMrId && onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded border border-slate-700 transition-colors font-mono"
              title={isExpanded ? 'Restaurar visualização lado a lado' : 'Expandir tela cheia para leitura do diff'}
              data-testid="toggle-expand-btn"
            >
              {isExpanded ? '↙ Restringir' : '⤢ Expandir Tela Cheia'}
            </button>
          )}
        </div>

        <h2 className="text-sm font-semibold text-slate-100 leading-snug">
          {selectedTask.name}
        </h2>

        {selectedMr?.iid ? (
          <ActivityAppBreakdown
            entry={{
              mrIid: selectedMr.iid,
              projectPath: selectedMr.project_path,
            }}
            autoLoad
          />
        ) : null}

        {/* Tab Navigation when an MR is selected */}
        {isValidMrId && numericMrIid && (
          <div className="flex items-center gap-2 mt-3 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'details'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
              data-testid="tab-details"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Detalhes da Tarefa</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('diff')}
              className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'diff'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
              data-testid="tab-diff"
            >
              <GitPullRequest className="w-3.5 h-3.5" />
              <span>Diff do MR #{numericMrIid}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pipeline')}
              className={`px-3 py-1 rounded-md text-xs flex items-center gap-1.5 transition-all ${pipelineTabClass}`}
              data-testid="tab-pipeline"
            >
              <PipelineTabIcon className={`w-3.5 h-3.5 ${mrPipelineStatus === 'running' ? 'animate-spin' : ''}`} />
              <span>Pipeline do MR #{numericMrIid}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMrId('');
                setActiveTab('details');
              }}
              className="ml-auto text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 bg-slate-800/60 px-2 py-1 rounded hover:bg-slate-800"
              title="Fechar visualização de MR"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Voltar aos detalhes</span>
            </button>
          </div>
        )}
      </div>

      {readingMr && numericMrIid ? (
        <div
          className="flex-1 min-h-0 flex flex-col"
          data-testid="task-detail-scroll"
        >
          <div className="flex-1 min-h-0 overflow-hidden p-3 pb-2">
            {activeTab === 'diff' ? (
              <MRDiffViewer
                mrIid={numericMrIid}
                projectPath={selectedMr?.project_path}
                webUrl={taskMrs.find((m) => m.iid === numericMrIid)?.web_url}
                hasConflict={Boolean(
                  selectedMr?.has_conflicts ||
                    selectedMr?.merge_status === 'cannot_be_merged' ||
                    selectedMr?.detailed_merge_status === 'conflict',
                )}
                taskId={selectedTask.id}
                targetBranch={selectedMr?.target_branch}
                mrTitle={selectedMr?.title}
                onDiffFullyViewedChange={handleDiffReviewedChange}
                onAllFilesViewed={() => {
                  const nextMrIid = getNextMrIid(taskMrs, numericMrIid);
                  if (nextMrIid !== null) {
                    setMrId(String(nextMrIid));
                  }
                }}
              />
            ) : (
              <PipelineViewer
                mrIid={numericMrIid}
                taskId={selectedTask.id}
                projectPath={selectedMr?.project_path || taskMrs[0]?.project_path}
              />
            )}
          </div>
          <div className="shrink-0 border-t border-slate-800 bg-slate-950/90 px-3 py-2 relative z-20">
            <ReviewChecklist
              {...checklistSharedProps}
              layout="dock"
              dockOpen={checklistDockOpen}
              onDockOpenChange={setChecklistDockOpen}
            />
            {mergeError && (
              <p className="mt-1.5 text-[10px] text-rose-400" data-testid="merge-error">
                {mergeError}
              </p>
            )}
            {crModel === 'new' &&
              !mergeReadiness.gate.allowed &&
              intention.primary.id === 'merge' && (
                <p
                  className="mt-1.5 text-[10px] text-amber-400/90"
                  data-testid="merge-blocked-reason"
                  title={mergeReadiness.gate.reason || ''}
                >
                  {mergeReadiness.gate.reason}
                </p>
              )}
          </div>
        </div>
      ) : (
        <div
          className="flex-1 overflow-y-auto flex flex-col"
          data-testid="task-detail-scroll"
        >
          <div className="p-4 pb-2 shrink-0">
            <ReviewChecklist {...checklistSharedProps} layout="inline" />
            {mergeError && (
              <p className="mt-1.5 text-[10px] text-rose-400" data-testid="merge-error">
                {mergeError}
              </p>
            )}
            {crModel === 'new' &&
              !mergeReadiness.gate.allowed &&
              intention.primary.id === 'merge' && (
                <p
                  className="mt-1.5 text-[10px] text-amber-400/90"
                  data-testid="merge-blocked-reason"
                  title={mergeReadiness.gate.reason || ''}
                >
                  {mergeReadiness.gate.reason}
                </p>
              )}
          </div>

          <div className="p-4 pt-2 space-y-6">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <User className="w-4 h-4 text-slate-500" />
                <span className="text-slate-400">Solicitante:</span>
                <span className="font-medium text-slate-200">
                  {selectedTask.creator.username}
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-300">
                <Tag className="w-4 h-4 text-slate-500" />
                <span className="text-slate-400">Tags:</span>
                <div className="flex flex-wrap gap-1">
                  {selectedTask.tags.map((t) => {
                    const tName = t.name.toLowerCase().trim();
                    let styleClass = 'bg-slate-800 text-slate-200 border-slate-700';
                    if (
                      tName === 'cr-ok' ||
                      tName === 'cr-front-end-ok' ||
                      tName === 'cr-front-ok' ||
                      tName === 'front-end-ok'
                    ) {
                      styleClass =
                        'bg-emerald-950/90 text-emerald-300 border-emerald-500/50';
                    } else if (
                      tName === 'cr-back-end-ok' ||
                      tName === 'cr-backend-ok' ||
                      tName === 'cr-back-ok'
                    ) {
                      styleClass =
                        'bg-purple-950/90 text-purple-300 border-purple-500/50';
                    } else if (
                      tName === 'cr-corrigir' ||
                      tName.includes('corrigir') ||
                      tName.includes('pendencia') ||
                      tName.includes('pendência')
                    ) {
                      styleClass = 'bg-rose-950/90 text-rose-300 border-rose-500/50';
                    } else if (tName.includes('qa') || tName.includes('homolog')) {
                      styleClass = 'bg-amber-950/90 text-amber-300 border-amber-500/50';
                    }

                    return (
                      <span
                        key={t.name}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium border ${styleClass} whitespace-nowrap shadow-sm`}
                      >
                        {t.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {selectedTask.description && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Descrição
                </h3>
                <p className="text-xs text-slate-300 bg-slate-950/50 p-3 rounded border border-slate-800/80 whitespace-pre-wrap">
                  {selectedTask.description}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Merge Requests ({selectedTask.mr_urls?.length || 0})
              </h3>
              <MRList taskId={selectedTask.id} />
            </div>

            {Boolean(taskMrs.length > 0) && (
              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-blue-400" /> Pipeline do MR #
                  {numericMrIid || taskMrs[0]?.iid || taskMrs[0]?.id}
                </h3>
                <div className="h-90 rounded-lg overflow-hidden border border-slate-800 shadow-md">
                  <PipelineViewer
                    mrIid={Number(numericMrIid || taskMrs[0]?.iid || taskMrs[0]?.id)}
                    taskId={selectedTask.id}
                    projectPath={selectedMr?.project_path || taskMrs[0]?.project_path}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
