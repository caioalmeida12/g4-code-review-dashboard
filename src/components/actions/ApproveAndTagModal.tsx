import React, { useState, useEffect } from 'react';
import {
  useApproveMR,
  useMergeMR,
  useTagTask,
  useUpdateTaskStatus,
  usePostClickUpComment,
  useReturnToCorrectionForPipeline,
  useReturnToCorrectionForConflict,
  useReturnWithReason,
} from '../../hooks/entities/useCRActions';
import { useTaskMRs, useMRPipeline } from '../../hooks/entities/useMRs';
import { useTaskComments, useTasks } from '../../hooks/entities/useTasks';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { getMRProjectName, isFlexPlatformMr } from '../../utils/mrUtils';
import { shouldSquash } from '../../utils/mergePolicy';
import { detectCrModel } from '../../utils/crModel';
import {
  classifyBaseMismatch,
  listWrongBaseBranches,
} from '../../utils/baseClassification';
import { buildReturnComment, mismatchToReturnReason } from '../../utils/mergePolicy';
import {
  hasProofAttestedComment,
  PROOF_ATTESTED_AUDIT_COMMENT,
} from '../../utils/proofAttestation';
import {
  isProofAttestedInSession,
  setProofAttestedInSession,
} from '../../utils/proofAttestationSession';
import { buildCrActionContext } from '../../utils/crActionContext';
import { ProofAttestationBlock } from './ProofAttestationBlock';
import { BaseMismatchBanner } from './BaseMismatchBanner';
import { DisabledTitleWrap } from './DisabledTitleWrap';
import { CheckCircle, Tag, GitPullRequest, X, Loader2, RotateCcw, AlertTriangle, Layers, MessageSquare } from 'lucide-react';

interface ApproveAndTagModalProps {
  isOpen: boolean;
  mode?: 'approve' | 'reject';
  taskId: string;
  taskCustomId?: string;
  mrIid?: number;
  initialWithoutAdvancing?: boolean;
  /** Confirmação enxuta a partir do checklist (sem painel de checkboxes). */
  slimConfirm?: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** Abre o DevolverModal com contexto de base (em vez de devolver direto). */
  onRequestDevolver?: (reasonId: import('../../utils/mergePolicy').ReturnReasonId) => void;
}

export const ApproveAndTagModal: React.FC<ApproveAndTagModalProps> = ({
  isOpen,
  mode = 'approve',
  taskId,
  taskCustomId,
  mrIid,
  initialWithoutAdvancing = false,
  slimConfirm = false,
  onClose,
  onSuccess,
  onRequestDevolver,
}) => {
  const isReject = mode === 'reject';
  const [withoutAdvancing, setWithoutAdvancing] = useState(!isReject && Boolean(initialWithoutAdvancing));
  const [approveMr, setApproveMr] = useState(!isReject && !initialWithoutAdvancing);
  const [addTag, setAddTag] = useState(true);
  const [selectedTag, setSelectedTag] = useState(isReject ? 'cr-front-end-corrigir' : 'cr-front-end-ok');
  const [targetStatus, setTargetStatus] = useState(
    isReject ? 'em correção' : initialWithoutAdvancing ? 'code review' : 'qa'
  );
  const [addComment, setAddComment] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [confirmUnfinishedPipeline, setConfirmUnfinishedPipeline] = useState(false);
  const [confirmMissingBackend, setConfirmMissingBackend] = useState(false);
  const [proofAttested, setProofAttested] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { status, search } = useTaskUrlParams();
  const { tasks } = useTasks({ status, search });
  const currentTask = tasks.find((t) => t.id === taskId || t.custom_id === taskId);
  const isMixed = Boolean(
    currentTask?.is_mixed ||
    currentTask?.touches_backend ||
    currentTask?.tags?.some((t) => t.name.toLowerCase().includes('back'))
  );
  const hasBackEndOk = Boolean(
    currentTask?.has_back_ok ||
    currentTask?.tags?.some((t) => {
      const tagLower = t.name.toLowerCase().trim();
      return tagLower === 'cr-back-end-ok' || tagLower === 'cr-backend-ok' || tagLower === 'cr-back-ok';
    })
  );
  const needsBackendOk = isMixed && !hasBackEndOk;

  const { mrs: taskMrs, isLoading: isMRsLoading } = useTaskMRs(taskId);
  const { comments: taskComments } = useTaskComments(taskId, isOpen && Boolean(taskId));
  const targetMr = mrIid ? taskMrs.find((m) => m.iid === mrIid) || taskMrs[0] : taskMrs[0];
  const effectiveMrIid = mrIid || targetMr?.iid;
  const targetIsFlexPlatform = isFlexPlatformMr(targetMr);

  // Só faz a busca secundária se o objeto MR principal ainda não possuir o status da pipeline
  const needsLivePipelineFetch =
    Boolean(effectiveMrIid) && !targetMr?.pipeline?.status && !(targetMr as any)?.pipeline_status;

  const { pipeline: livePipeline, isLoading: isPipelineLoading } = useMRPipeline(
    needsLivePipelineFetch ? effectiveMrIid || 0 : 0,
    targetMr?.project_path
  );

  const pipelineStatus =
    targetMr?.pipeline?.status ||
    (targetMr as any)?.pipeline_status ||
    livePipeline?.status;

  const isPipelineDataLoading = isMRsLoading || (needsLivePipelineFetch && isPipelineLoading && !pipelineStatus);
  const hasMrButNoPipelineData = Boolean(targetMr) && !pipelineStatus && !isPipelineDataLoading;

  useEffect(() => {
    const isAdvancingOff = !isReject && Boolean(initialWithoutAdvancing);
    setWithoutAdvancing(isAdvancingOff);
    setApproveMr(isAdvancingOff ? false : !isReject);
    setSelectedTag(isReject ? 'cr-front-end-corrigir' : 'cr-front-end-ok');
    setAddComment(isReject);
    setCommentText('');
    if (isAdvancingOff) {
      setTargetStatus('code review');
    } else if (!isReject && needsBackendOk) {
      setTargetStatus('code review');
    } else {
      setTargetStatus(isReject ? 'em correção' : 'qa');
    }
    setConfirmUnfinishedPipeline(false);
    setConfirmMissingBackend(false);
    const fromSession = !isReject && slimConfirm ? isProofAttestedInSession(taskId) : false;
    const fromClickUp = !isReject && hasProofAttestedComment(taskComments);
    setProofAttested(fromSession || fromClickUp);
    if (fromClickUp) {
      setProofAttestedInSession(taskId, true);
    }
  }, [
    mode,
    isReject,
    taskId,
    isOpen,
    needsBackendOk,
    initialWithoutAdvancing,
    slimConfirm,
    taskComments,
  ]);

  const handleWithoutAdvancingToggle = (checked: boolean) => {
    setWithoutAdvancing(checked);
    if (checked) {
      setApproveMr(false);
      setTargetStatus('code review');
    } else {
      setApproveMr(!isReject && Boolean(mrIid));
      setTargetStatus(needsBackendOk ? 'code review' : 'qa');
    }
  };

  const isMovingToQA = (targetStatus === 'qa' || targetStatus === 'aprovado') && !isReject;
  const isPipelineUnfinishedOrFailed =
    Boolean(targetMr) && (hasMrButNoPipelineData || (Boolean(pipelineStatus) && pipelineStatus !== 'success'));
  const showPipelineWarning = !isReject && isPipelineUnfinishedOrFailed;
  const needsPipelineConfirmation = isMovingToQA && isPipelineUnfinishedOrFailed;
  const isSubmitBlocked = isMRsLoading || isPipelineDataLoading;
  const needsBackendConfirmation = isMovingToQA && needsBackendOk;

  const conflictingMRs = taskMrs.filter(
    (m) =>
      Boolean(m.has_conflicts) ||
      m.merge_status === 'cannot_be_merged' ||
      m.detailed_merge_status === 'conflict'
  );
  const hasConflicts = conflictingMRs.length > 0;
  const hasMultipleConflicts = conflictingMRs.length > 1;

  const targetMrHasConflict =
    hasConflicts ||
    Boolean(
      targetMr?.has_conflicts ||
        targetMr?.merge_status === 'cannot_be_merged' ||
        targetMr?.detailed_merge_status === 'conflict'
    );

  const approveMRMutation = useApproveMR();
  const mergeMRMutation = useMergeMR();
  const tagTaskMutation = useTagTask();
  const updateStatusMutation = useUpdateTaskStatus();
  const postCommentMutation = usePostClickUpComment();
  const returnToCorrectionMutation = useReturnToCorrectionForPipeline();
  const returnToCorrectionForConflictMutation = useReturnToCorrectionForConflict();
  const returnWithReasonMutation = useReturnWithReason();
  const crModel = detectCrModel(currentTask?.tags || []);
  const taskTitle = currentTask?.name || '';
  const baseMismatch =
    targetMr?.target_branch != null
      ? classifyBaseMismatch(taskTitle, targetMr.target_branch, targetMr)
      : null;
  const baseBlocksAdvance = !isReject && Boolean(baseMismatch);

  const submitDisabled =
    isSubmitting ||
    isSubmitBlocked ||
    (!isReject && !proofAttested) ||
    baseBlocksAdvance ||
    (needsPipelineConfirmation && !confirmUnfinishedPipeline) ||
    (needsBackendConfirmation && !confirmMissingBackend);

  const submitDisabledTitle = (() => {
    if (isSubmitting) return 'Processando…';
    if (isSubmitBlocked) return 'Carregando dados dos Merge Requests e da pipeline…';
    if (baseBlocksAdvance) {
      return 'Base do MR incorreta — devolva pedindo migração antes de aprovar';
    }
    if (!isReject && !proofAttested) {
      return 'Marque "Vi a prova na task" antes de aprovar';
    }
    if (needsPipelineConfirmation && !confirmUnfinishedPipeline) {
      return 'Confirme o envio com pipeline incompleta ou falha';
    }
    if (needsBackendConfirmation && !confirmMissingBackend) {
      return 'Confirme o envio sem a tag cr-back-end-ok';
    }
    return null;
  })();

  if (!isOpen) return null;

  const handleBaseMismatchReturn = async () => {
    setErrorMsg(null);
    const reasonId = mismatchToReturnReason(baseMismatch) || 'feature_wrong_base';
    if (onRequestDevolver) {
      onClose();
      onRequestDevolver(reasonId);
      return;
    }
    try {
      const wrongBases = listWrongBaseBranches(taskTitle, taskMrs);
      if (crModel === 'new') {
        await returnWithReasonMutation.mutateAsync({
          ...buildCrActionContext({ task: currentTask }),
          taskId,
          reasonId,
          wrongBases,
        });
      } else {
        await returnToCorrectionMutation.mutateAsync({
          ...buildCrActionContext({ task: currentTask }),
          taskId,
          comment: buildReturnComment(reasonId, undefined, wrongBases),
        });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Falha ao devolver por base errada');
    }
  };

  const handleProofNotFoundReturn = async () => {
    setErrorMsg(null);
    try {
      if (crModel === 'new') {
        await returnWithReasonMutation.mutateAsync({
          ...buildCrActionContext({ task: currentTask }),
          taskId,
          reasonId: 'missing_proof',
        });
      } else {
        await returnToCorrectionMutation.mutateAsync({
          ...buildCrActionContext({ task: currentTask }),
          taskId,
          comment: buildReturnComment('missing_proof'),
        });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Falha ao devolver pedindo prova');
    }
  };

  const handleQuickReturnToCorrection = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await returnToCorrectionMutation.mutateAsync({
        taskId,
        comment: addComment && commentText.trim() ? commentText.trim() : 'Corrigir pipeline front-end',
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao retornar tarefa para correção');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickReturnToConflictCorrection = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      if (hasMultipleConflicts) {
        await returnToCorrectionForConflictMutation.mutateAsync({
          taskId,
          conflictingMRs: conflictingMRs.map((m) => ({
            mrIid: m.iid,
            mrTitle: m.title,
            projectName: getMRProjectName(m),
            targetBranch: m.target_branch,
          })),
          comment: addComment && commentText.trim() ? commentText.trim() : undefined,
        });
      } else {
        const target = conflictingMRs[0] || targetMr;
        const projectName = target ? getMRProjectName(target) : undefined;
        await returnToCorrectionForConflictMutation.mutateAsync({
          taskId,
          mrIid: target?.iid || mrIid,
          mrTitle: target?.title,
          projectName,
          targetBranch: target?.target_branch,
          comment: addComment && commentText.trim() ? commentText.trim() : undefined,
        });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao retornar tarefa para correção por conflito');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      if (isReject && hasConflicts) {
        await handleQuickReturnToConflictCorrection();
        return;
      }

      if (!isReject && !proofAttested) {
        setErrorMsg('Marque "Vi a prova na task" antes de aprovar.');
        setIsSubmitting(false);
        return;
      }

      if (!isReject && baseMismatch) {
        setErrorMsg('Base do MR incorreta — devolva pedindo migração antes de aprovar.');
        setIsSubmitting(false);
        return;
      }

      // 1. Atualiza o status da tarefa no ClickUp (Ação principal)
      await updateStatusMutation.mutateAsync({ taskId, status: targetStatus });

      // 2. Atualiza a tag no ClickUp (se selecionada)
      if (addTag && selectedTag) {
        await tagTaskMutation.mutateAsync({ taskId, tag: selectedTag }).catch((err) => {
          console.warn('[CR-WEB] Falha ao atualizar tag:', err?.message || err);
        });
      }

      // 3. Posta o comentário no ClickUp (se informado) + auditoria de prova no approve
      if (addComment) {
        const textToSend = commentText.trim() || (isReject ? 'Tarefa retornada para correção no Code Review.' : '');
        if (textToSend) {
          await postCommentMutation.mutateAsync({
            taskId,
            commentText: textToSend,
          }).catch((err) => {
            console.warn('[CR-WEB] Falha ao enviar comentário:', err?.message || err);
          });
        }
      }
      const mrsToApprove = mrIid
        ? taskMrs.filter((m) => m.iid === mrIid)
        : taskMrs;
      const willMergeFlexPlatform =
        approveMr && mrsToApprove.some((m) => isFlexPlatformMr(m));

      if (
        !isReject &&
        proofAttested &&
        !hasProofAttestedComment(taskComments) &&
        !willMergeFlexPlatform
      ) {
        await postCommentMutation
          .mutateAsync({ taskId, commentText: PROOF_ATTESTED_AUDIT_COMMENT })
          .catch((err) => {
            console.warn('[CR-WEB] Falha ao registrar atestado de prova:', err?.message || err);
          });
      }

      // 4. GitLab: flex-platform → merge; demais repos → só approve
      if (approveMr) {
        for (const m of mrsToApprove) {
          if (!m.iid) continue;
          if (isFlexPlatformMr(m)) {
            await mergeMRMutation.mutateAsync({
              ...buildCrActionContext({ task: currentTask, mr: m }),
              mrIid: m.iid,
              projectPath: m.project_path,
              squash: shouldSquash(m.source_branch || '', m.target_branch || ''),
              taskTitle: currentTask?.name,
              taskTags: currentTask?.tags,
              taskId,
              proofAttested: proofAttested === true,
            });
          } else {
            await approveMRMutation
              .mutateAsync({
                ...buildCrActionContext({ task: currentTask, mr: m }),
                mrIid: m.iid,
                projectPath: m.project_path,
                taskId,
              })
              .catch((err) => {
                console.warn('[CR-WEB] Falha ao aprovar MR no GitLab:', err?.message || err);
              });
          }
        }
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao processar ação de Code Review');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="cr-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      data-testid="approve-modal"
    >
      <div className="cr-modal-panel bg-card border rounded-xl w-full max-w-md shadow-2xl overflow-hidden text-foreground">
        {/* Header */}
        <div className="p-4 border-b border bg-muted/50 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            {isReject ? (
              <>
                <RotateCcw className="w-4 h-4 text-amber-400" />
                <span>Enviar Tarefa {taskCustomId || taskId} para Correção</span>
              </>
            ) : (
              <>
                <CheckCircle className="w-4 h-4 text-emerald-400" />
                <span>Aprovar e Mover Tarefa {taskCustomId || taskId}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {(isMRsLoading || isPipelineDataLoading) && (
            <div className="p-3 bg-primary/10 border-primary/40 rounded text-blue-600 dark:text-blue-400 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Carregando dados dos Merge Requests e status da pipeline…
            </div>
          )}
          {errorMsg && (
            <div className="p-3 bg-rose-950/60 border-rose-800 rounded text-rose-300">
              {errorMsg}
            </div>
          )}

          {baseMismatch && targetMr && (
            <BaseMismatchBanner
              reason={baseMismatch}
              taskTitle={taskTitle}
              actualTarget={targetMr.target_branch}
              mrs={taskMrs}
              mrsLoading={isMRsLoading}
              onDevolver={() => void handleBaseMismatchReturn()}
            />
          )}

          {slimConfirm && !isReject ? (
            <div
              className="space-y-2 bg-muted/40 p-3 rounded-lg border-emerald-800/40"
              data-testid="approve-slim-summary"
            >
              <p className="text-foreground font-semibold text-xs">Confirmar intenção</p>
              <ul className="text-foreground space-y-1 list-disc list-inside">
                <li>
                  Tag <span className="font-mono text-emerald-300">{selectedTag}</span>
                </li>
                <li>Status: {targetStatus}</li>
                {approveMr && effectiveMrIid ? (
                  <li>
                    {targetIsFlexPlatform ? 'Mergear' : 'Aprovar'} MR #
                    {effectiveMrIid} no GitLab
                    {targetIsFlexPlatform
                      ? shouldSquash(
                          targetMr?.source_branch || '',
                          targetMr?.target_branch || '',
                        )
                        ? ' (flex-platform, com squash)'
                        : ' (flex-platform, sem squash — protected)'
                      : ''}
                  </li>
                ) : (
                  <li>Sem aprovar/mergear no GitLab</li>
                )}
                <li>{proofAttested ? 'Prova atestada' : 'Prova ainda não atestada'}</li>
                {needsBackendOk ? (
                  <li>Tarefa mista — permanece em Code Review sem cr-back-end-ok</li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {/* Action Checkboxes */}
          <div
            className={`space-y-3 bg-muted/40 p-3 rounded-lg border/60 ${
              slimConfirm && !isReject ? 'hidden' : ''
            }`}
          >
            {!isReject && (
              <ProofAttestationBlock
                taskId={taskId}
                taskUrl={currentTask?.url}
                attested={proofAttested}
                onAttestedChange={setProofAttested}
                syncSession={false}
                onProofNotFound={handleProofNotFoundReturn}
                proofNotFoundPending={
                  returnToCorrectionMutation.isPending ||
                  returnWithReasonMutation.isPending
                }
              />
            )}

            {!isReject && (
              <label className="flex items-start gap-3 cursor-pointer pb-2.5 border-b border/60">
                <input
                  type="checkbox"
                  checked={withoutAdvancing}
                  onChange={(e) => handleWithoutAdvancingToggle(e.target.checked)}
                  className="rounded border text-blue-500 focus:ring-primary bg-card w-4 h-4 mt-0.5"
                  data-testid="without-advancing-checkbox"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="text-foreground font-semibold text-xs flex items-center gap-1.5">
                    Aprovar sem avançar (Sem aprovar no GitLab / Manter em Code Review)
                  </span>
                  <span className="text-[11px] text-muted-foreground leading-snug">
                    Apenas insere a tag de aprovação no ClickUp, sem aprovar o MR no GitLab e sem mover para QA (útil para quando as pipelines falham por falta de runner).
                  </span>
                </div>
              </label>
            )}

            {mrIid && (
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={approveMr}
                  onChange={(e) => setApproveMr(e.target.checked)}
                  disabled={withoutAdvancing}
                  title={
                    withoutAdvancing
                      ? 'Desmarcado porque "Aprovar sem avançar" está ativo'
                      : undefined
                  }
                  className="rounded border text-blue-600 focus:ring-blue-500 bg-card w-4 h-4 disabled:opacity-40"
                />
                <div className={`flex items-center gap-2 font-medium ${withoutAdvancing ? 'text-muted-foreground' : 'text-foreground'}`}>
                  <GitPullRequest className="w-3.5 h-3.5 text-primary" />
                  <span>
                    {targetIsFlexPlatform ? 'Mergear' : 'Aprovar'} MR #{mrIid} no
                    GitLab
                    {targetIsFlexPlatform
                      ? shouldSquash(
                          targetMr?.source_branch || '',
                          targetMr?.target_branch || '',
                        )
                        ? ' (com squash)'
                        : ' (sem squash — protected)'
                      : ''}
                  </span>
                </div>
              </label>
            )}

            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addTag}
                  onChange={(e) => setAddTag(e.target.checked)}
                  className="rounded border text-emerald-600 focus:ring-emerald-500 bg-card w-4 h-4"
                />
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <Tag className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Adicionar Tag no ClickUp</span>
                </div>
              </label>

              {addTag && (
                <div className="ml-7">
                  <select
                    value={selectedTag}
                    onChange={(e) => setSelectedTag(e.target.value)}
                    className="w-full bg-background border rounded p-1.5 text-foreground text-xs font-mono"
                    data-testid="tag-select"
                  >
                    <option value="cr-front-end-ok">cr-front-end-ok (Aprovado Front-end)</option>
                    <option value="cr-front-end-corrigir">cr-front-end-corrigir (Necessita Correção)</option>
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addComment}
                  onChange={(e) => setAddComment(e.target.checked)}
                  className="rounded border text-purple-600 focus:ring-purple-500 bg-card w-4 h-4"
                  data-testid="add-comment-checkbox"
                />
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <MessageSquare className="w-3.5 h-3.5 text-purple-400" />
                  <span>Adicionar Comentário no ClickUp</span>
                </div>
              </label>

              {addComment && (
                <div className="ml-7">
                  <textarea
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Escreva um comentário explicativo para incluir na tarefa do ClickUp..."
                    rows={3}
                    className="w-full bg-background border rounded p-2 text-foreground text-xs focus:outline-none focus:border-purple-500 font-sans resize-y"
                    data-testid="modal-comment-textarea"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Status Selection */}
          {!(slimConfirm && !isReject) && (
            <div className="space-y-1.5">
              <label className="block text-muted-foreground font-medium">
                Mover status no ClickUp para:
              </label>
              <select
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value)}
                className="w-full bg-background border rounded-lg p-2 text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus:border-ring font-mono text-xs"
                data-testid="status-select"
              >
                <option value="em correção">Em Correção</option>
                <option value="qa">QA / Homologação</option>
                <option value="aprovado">Aprovado / Concluído</option>
                <option value="code review">Code Review (Manter)</option>
              </select>
            </div>
          )}

          {/* Merge Conflict Warning Banner */}
          {targetMrHasConflict && (
            <div
              className="p-3.5 rounded-lg border bg-rose-950/80 border-rose-800/90 text-rose-200 flex flex-col gap-2"
              data-testid="conflict-warning-banner"
            >
              <div className="flex items-center gap-2 font-semibold text-xs text-rose-300">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  {hasMultipleConflicts
                    ? `Atenção: A tarefa possui ${conflictingMRs.length} Merge Requests com conflito de merge!`
                    : `Atenção: O Merge Request ${targetMr ? `!${targetMr.iid}` : ''} (${targetMr ? getMRProjectName(targetMr) : 'Projeto G4'}) possui conflitos de merge com a branch de destino (${targetMr?.target_branch || 'target'})!`}
                </span>
              </div>
              {hasMultipleConflicts ? (
                <div className="text-[11px] text-foreground space-y-1 bg-muted/50 p-2 rounded border-rose-900/60">
                  <p className="font-semibold text-rose-300">Merge Requests com conflito:</p>
                  <ul className="list-disc list-inside space-y-0.5 font-mono">
                    {conflictingMRs.map((m) => (
                      <li key={m.id || m.iid}>
                        MR !{m.iid} ({m.title}) no repositório {getMRProjectName(m)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-[11px] text-foreground">
                  Não é possível realizar o merge automaticamente no GitLab até que os conflitos de código sejam resolvidos.
                </p>
              )}
              <div className="pt-2 mt-1 border-t border-rose-900/80 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-rose-300 font-medium">
                  Devolver para correção comentando no ClickUp:
                </span>
                <DisabledTitleWrap
                  disabled={isSubmitting}
                  title={isSubmitting ? 'Processando…' : null}
                >
                  <button
                    type="button"
                    onClick={handleQuickReturnToConflictCorrection}
                    disabled={isSubmitting}
                    title={isSubmitting ? 'Processando…' : undefined}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded text-xs font-semibold shadow transition-colors disabled:opacity-50"
                    data-testid="quick-return-conflict-btn"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {hasMultipleConflicts
                        ? `Retornar (${conflictingMRs.length} MRs individualmente)`
                        : 'Retornar para Correção ("Conflito de Merge")'}
                    </span>
                  </button>
                </DisabledTitleWrap>
              </div>
            </div>
          )}

          {/* Pipeline Warning & Required Confirmation */}
          {showPipelineWarning && !(slimConfirm && !isReject) && (
            <div
              className={`p-3.5 rounded-lg border flex flex-col gap-2 ${
                pipelineStatus === 'failed'
                  ? 'bg-rose-950/70 border-rose-800/80 text-rose-200'
                  : hasMrButNoPipelineData
                  ? 'bg-muted/70 border/80 text-foreground'
                  : 'bg-amber-950/70 border-amber-800/80 text-amber-200'
              }`}
              data-testid="pipeline-warning-banner"
            >
              <div className="flex items-center gap-2 font-semibold text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {hasMrButNoPipelineData
                    ? 'Atenção: Não foi possível obter o status da pipeline deste MR.'
                    : pipelineStatus === 'failed'
                    ? 'Atenção: A pipeline deste MR falhou!'
                    : `Atenção: A pipeline deste MR ainda não foi concluída (${pipelineStatus || 'em andamento'})`}
                </span>
              </div>
              <p className="text-[11px] text-foreground">
                Avançar esta tarefa para Homologação sem a pipeline ter passado com sucesso pode introduzir erros no ambiente de QA.
              </p>
              <div className="pt-2 mt-1 border-t border/60 flex flex-wrap items-center justify-between gap-2">
                {!withoutAdvancing && (
                  <button
                    type="button"
                    onClick={() => handleWithoutAdvancingToggle(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary hover:bg-primary/90 text-white rounded text-xs font-semibold shadow transition-colors"
                    data-testid="quick-approve-without-advancing-btn"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Aprovar sem avançar (Sem runner / Manter em CR)</span>
                  </button>
                )}
                {pipelineStatus === 'failed' && (
                  <DisabledTitleWrap
                    disabled={isSubmitting}
                    title={isSubmitting ? 'Processando…' : null}
                  >
                    <button
                      type="button"
                      onClick={handleQuickReturnToCorrection}
                      disabled={isSubmitting}
                      title={isSubmitting ? 'Processando…' : undefined}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded text-xs font-semibold shadow transition-colors disabled:opacity-50"
                      data-testid="quick-return-to-correction-btn"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retornar para Correção</span>
                    </button>
                  </DisabledTitleWrap>
                )}
              </div>
              {isMovingToQA && (
                <label className="flex items-start gap-2.5 cursor-pointer mt-1 pt-2 border-t border/60">
                  <input
                    type="checkbox"
                    checked={confirmUnfinishedPipeline}
                    onChange={(e) => setConfirmUnfinishedPipeline(e.target.checked)}
                    className="rounded border text-amber-600 focus:ring-amber-500 bg-card w-4 h-4 mt-0.5"
                    data-testid="confirm-pipeline-checkbox"
                  />
                  <span className="text-[11px] font-medium text-foreground leading-snug">
                    Estou ciente do status da pipeline e confirmo que desejo avançar para Homologação mesmo assim.
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Mixed Task Notice & Backend Approval Requirement */}
          {needsBackendOk && !(slimConfirm && !isReject) && (
            <div
              className="p-3.5 rounded-lg border bg-purple-950/60 border-purple-800/80 text-purple-200 flex flex-col gap-2"
              data-testid="mixed-task-warning"
            >
              <div className="flex items-center gap-2 font-semibold text-xs text-purple-300">
                <Layers className="w-4 h-4 text-purple-400 shrink-0" />
                <span>Tarefa Mista (Front-end & Back-end)</span>
              </div>
              <p className="text-[11px] text-foreground">
                A tag <strong className="text-emerald-400">cr-front-end-ok</strong> será adicionada ao ClickUp. Como o Back-end ainda não aprovou (falta a tag <strong className="text-purple-300">cr-back-end-ok</strong>), a tarefa permanecerá em <strong>Code Review</strong> até a aprovação do Back-end.
              </p>

              {targetStatus === 'qa' && (
                <label className="flex items-start gap-2.5 cursor-pointer mt-1 pt-2 border-t border-purple-900/60">
                  <input
                    type="checkbox"
                    checked={confirmMissingBackend}
                    onChange={(e) => setConfirmMissingBackend(e.target.checked)}
                    className="rounded border text-purple-600 focus:ring-purple-500 bg-card w-4 h-4 mt-0.5"
                    data-testid="confirm-backend-checkbox"
                  />
                  <span className="text-[11px] font-medium text-foreground leading-snug">
                    Estou ciente de que a tag cr-back-end-ok está ausente e desejo forçar o envio desta tarefa para QA.
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border/80">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-1.5 rounded-lg bg-muted hover:bg-accent text-foreground transition-colors font-medium"
            >
              Cancelar
            </button>
            <DisabledTitleWrap disabled={submitDisabled} title={submitDisabledTitle}>
              <button
                type="submit"
                disabled={submitDisabled}
                title={submitDisabledTitle || undefined}
                data-testid={isReject ? 'confirm-reject-btn' : 'confirm-approve-btn'}
                className={`px-4 py-1.5 rounded-lg font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 ${
                  isReject
                    ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/20'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processando...
                  </>
                ) : isReject ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    Confirmar Envio para Correção
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-3.5 h-3.5" />
                    Confirmar Aprovação
                  </>
                )}
              </button>
            </DisabledTitleWrap>
          </div>
        </form>
      </div>
    </div>
  );
};
