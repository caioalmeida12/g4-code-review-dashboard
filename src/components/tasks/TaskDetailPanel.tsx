import React, { useState, useEffect, useRef } from 'react';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { useTaskComments, useTasks } from '../../hooks/entities/useTasks';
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
} from '../../utils/mrUtils';
import { resolveEffectiveCrModel } from '../../utils/crModel';
import { evaluateTaskMergeReadiness } from '../../utils/newModelGates';
import { mismatchToReturnReason, type ReturnReasonId } from '../../utils/mergePolicy';
import {
  isProofAttestedInSession,
  setProofAttestedInSession,
} from '../../utils/proofAttestationSession';
import { hasProofAttestedComment } from '../../utils/proofAttestation';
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
  FileText,
  ArrowLeft,
  GitPullRequest,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { useBranchMapVersion } from '../../hooks/entities/useBranchMap';
import { classifyPipelineHealth } from '../../utils/pipelineJobPolicy';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';
import { StatusPill, statusTone } from '../../utils/statusTone';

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
  const { comments: taskComments } = useTaskComments(taskId, Boolean(taskId));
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
  const branchMapVersion = useBranchMapVersion();
  void branchMapVersion;

  const selectedTask = tasks.find((t) => t.id === taskId || t.custom_id === taskId);
  const isValidMrId = Boolean(mrId) && mrId !== 'undefined';

  const prevTaskIdRef = useRef<string>(taskId);
  /** Por taskId: usuário desmarcou "Vi a prova" ou marcou "Não encontrei" nesta sessão. */
  const proofManualNegativeRef = useRef<Map<string, boolean>>(new Map());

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

  useEffect(() => {
    if (!taskId || proofManualNegativeRef.current.get(taskId)) return;
    if (!hasProofAttestedComment(taskComments)) return;
    setProofAttested(true);
    setProofAttestedInSession(taskId, true);
  }, [taskId, taskComments]);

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
      <div className="h-full flex items-center justify-center p-8 text-center text-sm text-muted-foreground">
        Selecione uma tarefa na tabela para ver os detalhes e Merge Requests.
      </div>
    );
  }

  const rawNumericIid = isValidMrId ? Number(mrId) : null;
  const numericMrIid = rawNumericIid !== null && !isNaN(rawNumericIid) ? rawNumericIid : null;
  const effectiveMrIid =
    numericMrIid ?? (taskMrs[0]?.iid != null ? Number(taskMrs[0].iid) : null);

  const selectedMr = taskMrs.find((m) => m.iid === numericMrIid) || taskMrs[0];
  const selectedMrProjectName = selectedMr ? getMRProjectName(selectedMr) : '';
  const mrPipelineStatus = selectedMr?.pipeline?.status;
  const pipelineHealth = classifyPipelineHealth(mrPipelineStatus, selectedMr?.pipeline?.jobs);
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
    if (!value) {
      proofManualNegativeRef.current.set(selectedTask.id, true);
    } else {
      proofManualNegativeRef.current.delete(selectedTask.id);
    }
    setProofAttestedInSession(selectedTask.id, value);
    setProofAttested(value);
  };

  const handleProofNotFoundChange = (value: boolean) => {
    if (value) {
      proofManualNegativeRef.current.set(selectedTask.id, true);
      setProofAttested(false);
      setProofAttestedInSession(selectedTask.id, false);
    } else if (proofManualNegativeRef.current.get(selectedTask.id)) {
      proofManualNegativeRef.current.delete(selectedTask.id);
    }
    setProofNotFound(value);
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

  let PipelineTabIcon = Activity;
  let pipelineTabVariant: 'default' | 'outline' | 'secondary' | 'destructive' = 'outline';

  if (pipelineHealth === 'warning') {
    PipelineTabIcon = AlertTriangle;
    pipelineTabVariant = activeTab === 'pipeline' ? 'secondary' : 'outline';
  } else if (mrPipelineStatus === 'success') {
    PipelineTabIcon = CheckCircle2;
    pipelineTabVariant = activeTab === 'pipeline' ? 'default' : 'outline';
  } else if (mrPipelineStatus === 'failed') {
    PipelineTabIcon = XCircle;
    pipelineTabVariant = activeTab === 'pipeline' ? 'destructive' : 'outline';
  } else if (mrPipelineStatus === 'running') {
    PipelineTabIcon = Clock;
    pipelineTabVariant = activeTab === 'pipeline' ? 'secondary' : 'outline';
  } else {
    pipelineTabVariant = activeTab === 'pipeline' ? 'secondary' : 'outline';
  }

  const mrAuthorNamesFromMrs = [
    ...new Set(
      taskMrs
        .map((m) => m.author?.name || m.author?.username)
        .filter((name): name is string => Boolean(name)),
    ),
  ];
  const mrAuthorNames =
    mrAuthorNamesFromMrs.length > 0
      ? mrAuthorNamesFromMrs
      : selectedTask.mr_authors?.length
        ? selectedTask.mr_authors
        : selectedTask.creator?.username
          ? [selectedTask.creator.username]
          : [];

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
    onProofNotFoundChange: handleProofNotFoundChange,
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

  const taskStatusTone = statusTone(selectedTask.status?.status);

  return (
    <div
      className="h-full min-h-0 flex flex-col bg-background text-foreground overflow-hidden"
      data-testid="task-detail-panel"
    >
      <div className="px-6 py-4 border-b bg-background shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap min-w-0">
            <span className="font-mono text-xs text-muted-foreground">
              {selectedTask.custom_id || selectedTask.id}
            </span>
            <StatusPill
              tone={taskStatusTone.textClass}
              label={taskStatusTone.label}
              solid={taskStatusTone.solid}
            />
            {mrAuthorNames.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground min-w-0">
                <User className="size-3 shrink-0" />
                <span className="truncate">{mrAuthorNames.join(', ')}</span>
              </span>
            )}
            {selectedTask.url && (
              <a
                href={selectedTask.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                ClickUp ↗
              </a>
            )}
            {isValidMrId && numericMrIid && (
              <Badge variant="outline" className="text-[11px] font-mono">
                MR #{numericMrIid}
                {selectedMrProjectName ? ` (${selectedMrProjectName})` : ''}
              </Badge>
            )}
          </div>

          {isValidMrId && onToggleExpand && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onToggleExpand}
              title={
                isExpanded
                  ? 'Restaurar visualização lado a lado'
                  : 'Expandir tela cheia para leitura do diff'
              }
              data-testid="toggle-expand-btn"
            >
              {isExpanded ? 'Restringir' : 'Expandir'}
            </Button>
          )}
        </div>

        <h2 className="text-lg font-semibold tracking-tight text-foreground mt-1 leading-snug">
          {selectedTask.name}
        </h2>

        {isValidMrId && numericMrIid && (
          <div className="mt-3 inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg bg-muted p-0.5">
            <Button
              type="button"
              variant={activeTab === 'details' ? 'secondary' : 'ghost'}
              size="xs"
              onClick={() => setActiveTab('details')}
              className={activeTab === 'details' ? 'bg-background shadow-xs' : undefined}
              data-testid="tab-details"
            >
              <FileText className="w-3.5 h-3.5" />
              Detalhes
            </Button>

            <Button
              type="button"
              variant={activeTab === 'diff' ? 'secondary' : 'ghost'}
              size="xs"
              onClick={() => setActiveTab('diff')}
              className={activeTab === 'diff' ? 'bg-background shadow-xs' : undefined}
              data-testid="tab-diff"
            >
              <GitPullRequest className="w-3.5 h-3.5" />
              Diff do MR #{numericMrIid}
            </Button>

            <Button
              type="button"
              variant={pipelineTabVariant}
              size="xs"
              onClick={() => setActiveTab('pipeline')}
              className={cn(
                activeTab === 'pipeline' && 'bg-background shadow-xs',
                mrPipelineStatus === 'success' &&
                  activeTab !== 'pipeline' &&
                  'text-status-approved',
                pipelineHealth === 'warning' &&
                  activeTab !== 'pipeline' &&
                  'text-amber-600 dark:text-amber-300',
                mrPipelineStatus === 'failed' &&
                  pipelineHealth !== 'warning' &&
                  activeTab !== 'pipeline' &&
                  'text-status-fix',
                mrPipelineStatus === 'running' &&
                  activeTab !== 'pipeline' &&
                  'text-status-progress',
              )}
              data-testid="tab-pipeline"
            >
              <PipelineTabIcon
                className={cn('w-3.5 h-3.5', mrPipelineStatus === 'running' && 'animate-spin')}
              />
              Pipeline do MR #{numericMrIid}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setMrId('');
                setActiveTab('details');
              }}
              title="Fechar visualização de MR"
            >
              <ArrowLeft className="w-3 h-3" />
              Voltar
            </Button>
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
          <div className="shrink-0 border-t bg-background px-3 py-2 relative z-20">
            <ReviewChecklist
              {...checklistSharedProps}
              layout="dock"
              dockOpen={checklistDockOpen}
              onDockOpenChange={setChecklistDockOpen}
            />
            {mergeError && (
              <p className="mt-1.5 text-[10px] text-destructive" data-testid="merge-error">
                {mergeError}
              </p>
            )}
            {crModel === 'new' &&
              !mergeReadiness.gate.allowed &&
              intention.primary.id === 'merge' && (
                <p
                  className="mt-1.5 text-[10px] text-status-qa"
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
          className="flex-1 min-h-0 overflow-y-auto px-6 py-5 flex flex-col gap-6"
          data-testid="task-detail-scroll"
        >
          <ReviewChecklist {...checklistSharedProps} layout="inline" />
          {mergeError && (
            <p className="order-1 -mt-4 text-[11px] text-destructive" data-testid="merge-error">
              {mergeError}
            </p>
          )}
          {crModel === 'new' &&
            !mergeReadiness.gate.allowed &&
            intention.primary.id === 'merge' && (
              <p
                className="order-1 -mt-4 text-[11px] text-status-qa"
                data-testid="merge-blocked-reason"
                title={mergeReadiness.gate.reason || ''}
              >
                {mergeReadiness.gate.reason}
              </p>
            )}

          <section className="order-2 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Merge Requests
                <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">
                  {selectedTask.mr_urls?.length || 0}
                </span>
              </h3>
              {(selectedTask.tags || []).length > 0 && (
                <p className="text-[10px] text-muted-foreground/75 font-mono text-right truncate">
                  {selectedTask.tags.map((t) => t.name).join(' · ')}
                </p>
              )}
            </div>
            <MRList taskId={selectedTask.id} />
            {selectedMr?.iid ? (
              <ActivityAppBreakdown
                entry={{
                  mrIid: selectedMr.iid,
                  projectPath: selectedMr.project_path,
                }}
                autoLoad
              />
            ) : null}
          </section>

          {selectedTask.description ? (
            <section className="order-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Descrição
              </h3>
              <p className="text-[13px] leading-relaxed text-foreground/90 whitespace-pre-wrap">
                {selectedTask.description}
              </p>
            </section>
          ) : null}

          {Boolean(taskMrs.length > 0) && (
            <section className="order-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> Pipeline do MR #
                {numericMrIid || taskMrs[0]?.iid || taskMrs[0]?.id}
              </h3>
              <div className="h-96 rounded-lg overflow-hidden border bg-card">
                <PipelineViewer
                  mrIid={Number(numericMrIid || taskMrs[0]?.iid || taskMrs[0]?.id)}
                  taskId={selectedTask.id}
                  projectPath={selectedMr?.project_path || taskMrs[0]?.project_path}
                />
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
