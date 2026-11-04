import React, { useState, useEffect, useRef } from 'react';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { useTasks } from '../../hooks/entities/useTasks';
import { useTaskMRs } from '../../hooks/entities/useMRs';
import { useMergeMR } from '../../hooks/entities/useCRActions';
import { MRList } from '../mr/MRList';
import { MRDiffViewer } from '../mr/MRDiffViewer';
import { PipelineViewer } from '../pipeline/PipelineViewer';
import { getMRProjectName, isFrontendMR } from '../../utils/mrUtils';
import { detectCrModel } from '../../utils/crModel';
import { evaluateTaskMergeReadiness } from '../../utils/newModelGates';
import { mismatchToReturnReason, type ReturnReasonId } from '../../utils/mergePolicy';
import {
  ExternalLink,
  User,
  Tag,
  FileText,
  CheckCircle,
  ArrowLeft,
  GitPullRequest,
  RotateCcw,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  GitMerge,
} from 'lucide-react';

interface TaskDetailPanelProps {
  onOpenApproveModal?: (taskId: string, customId?: string, mrIid?: number, withoutAdvancing?: boolean) => void;
  onOpenCorrectionModal?: (taskId: string, customId?: string, mrIid?: number) => void;
  onOpenDevolverModal?: (taskId: string, customId?: string, reasonId?: ReturnReasonId) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

export const TaskDetailPanel: React.FC<TaskDetailPanelProps> = ({
  onOpenApproveModal,
  onOpenCorrectionModal,
  onOpenDevolverModal,
  isExpanded,
  onToggleExpand,
}) => {
  const { taskId, status, search, mrId, setMrId, showBackend } = useTaskUrlParams();
  const { tasks } = useTasks({ status, search, showBackend });
  const { mrs: taskMrs, isFetching: isMRsFetching } = useTaskMRs(taskId);
  const [activeTab, setActiveTab] = useState<'details' | 'diff' | 'pipeline'>('details');
  const [mergeError, setMergeError] = useState<string | null>(null);
  const mergeMRMutation = useMergeMR();

  const selectedTask = tasks.find((t) => t.id === taskId || t.custom_id === taskId);
  const isValidMrId = Boolean(mrId) && mrId !== 'undefined';

  const prevTaskIdRef = useRef<string>(taskId);

  // Reseta mrId quando o usuário navega para outra tarefa na listagem lateral
  useEffect(() => {
    if (prevTaskIdRef.current && prevTaskIdRef.current !== taskId) {
      setMrId('');
    }
    prevTaskIdRef.current = taskId;
  }, [taskId, setMrId]);

  // Quando mrId muda na URL, ativa automaticamente a aba do Diff se mrId estiver preenchido
  useEffect(() => {
    if (isValidMrId) {
      setActiveTab('diff');
    } else {
      setActiveTab('details');
    }
  }, [mrId, isValidMrId]);

  if (!taskId || !selectedTask) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center text-slate-500 bg-slate-900 border border-slate-800 rounded-lg">
        Selecione uma tarefa na tabela para ver os detalhes e Merge Requests.
      </div>
    );
  }

  const rawNumericIid = isValidMrId ? Number(mrId) : null;
  const numericMrIid = rawNumericIid !== null && !isNaN(rawNumericIid) ? rawNumericIid : null;

  const selectedMr = taskMrs.find((m) => m.iid === numericMrIid);
  const selectedMrIsFrontend = selectedMr ? isFrontendMR(selectedMr) : true;
  const selectedMrProjectName = selectedMr ? getMRProjectName(selectedMr) : '';
  const mrPipelineStatus = selectedMr?.pipeline?.status;
  const crModel = detectCrModel(selectedTask.tags);
  const mergeReadiness = evaluateTaskMergeReadiness(
    selectedTask,
    taskMrs,
    numericMrIid,
  );

  const handleMergeClick = async () => {
    if (!mergeReadiness.primaryMr || !mergeReadiness.gate.allowed) return;
    setMergeError(null);
    try {
      await mergeMRMutation.mutateAsync({
        mrIid: mergeReadiness.primaryMr.iid,
        projectPath: mergeReadiness.primaryMr.project_path,
        squash: mergeReadiness.squash,
        taskTitle: selectedTask.name,
        taskTags: selectedTask.tags,
        taskId: selectedTask.id,
      });
    } catch (err: any) {
      setMergeError(err?.message || 'Falha ao mergear');
    }
  };

  const handleDevolverClick = () => {
    const reason =
      mismatchToReturnReason(mergeReadiness.baseMismatch) ||
      (!mergeReadiness.synced ? 'mr_not_synced' : 'other');
    onOpenDevolverModal?.(
      selectedTask.id,
      selectedTask.custom_id || undefined,
      reason as ReturnReasonId,
    );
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

          {/* Action Buttons in Header */}
          <div className="flex flex-wrap items-center gap-2">
            {crModel === 'old' && onOpenApproveModal && (
              <div className="inline-flex items-center rounded overflow-hidden shadow-sm shadow-emerald-600/20">
                <button
                  type="button"
                  onClick={() =>
                    onOpenApproveModal(
                      selectedTask.id,
                      selectedTask.custom_id || undefined,
                      numericMrIid ? numericMrIid : undefined,
                      false
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs text-white bg-emerald-600 hover:bg-emerald-500 font-semibold px-3 py-1 transition-colors"
                  data-testid="approve-and-move-btn"
                >
                  <CheckCircle className="w-3.5 h-3.5" /> Aprovar e Mover
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenApproveModal(
                      selectedTask.id,
                      selectedTask.custom_id || undefined,
                      numericMrIid ? numericMrIid : undefined,
                      true
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs text-emerald-100 bg-emerald-700 hover:bg-emerald-600 font-medium px-2.5 py-1 border-l border-emerald-500/50 transition-colors"
                  title="Marcar como aprovado com tag no ClickUp, sem aprovar no GitLab e sem mover status (ex: pipelines sem runner)"
                  data-testid="approve-without-advancing-btn"
                >
                  (Sem Avançar)
                </button>
              </div>
            )}

            {crModel === 'old' && onOpenCorrectionModal && (
              <button
                type="button"
                onClick={() =>
                  onOpenCorrectionModal(
                    selectedTask.id,
                    selectedTask.custom_id || undefined,
                    numericMrIid ? numericMrIid : undefined
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs text-white bg-amber-600 hover:bg-amber-500 font-semibold px-3 py-1 rounded transition-colors shadow-sm shadow-amber-600/20"
                data-testid="send-to-correction-btn"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Enviar para Correção
              </button>
            )}

            {crModel === 'new' && (
              <>
                <button
                  type="button"
                  onClick={handleMergeClick}
                  disabled={!mergeReadiness.gate.allowed || mergeMRMutation.isPending}
                  title={mergeReadiness.gate.reason || 'Merge imediato (modelo novo)'}
                  className="inline-flex items-center gap-1.5 text-xs text-white bg-emerald-600 hover:bg-emerald-500 font-semibold px-3 py-1 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  data-testid="merge-mr-btn"
                >
                  {mergeMRMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <GitMerge className="w-3.5 h-3.5" />
                  )}
                  Merge
                </button>
                {onOpenDevolverModal && (
                  <button
                    type="button"
                    onClick={handleDevolverClick}
                    className="inline-flex items-center gap-1.5 text-xs text-white bg-amber-600 hover:bg-amber-500 font-semibold px-3 py-1 rounded transition-colors"
                    data-testid="devolver-btn"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Devolver
                  </button>
                )}
                {!mergeReadiness.gate.allowed && (
                  <span
                    className="text-[10px] text-amber-400/90 max-w-[220px] truncate"
                    data-testid="merge-blocked-reason"
                    title={mergeReadiness.gate.reason || ''}
                  >
                    {mergeReadiness.gate.reason}
                  </span>
                )}
                {mergeError && (
                  <span className="text-[10px] text-rose-400" data-testid="merge-error">
                    {mergeError}
                  </span>
                )}
              </>
            )}

            <a
              href={selectedTask.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded transition-colors"
            >
              ClickUp <ExternalLink className="w-3 h-3" />
            </a>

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
        </div>
        <h2 className="text-sm font-semibold text-slate-100 leading-snug">
          {selectedTask.name}
        </h2>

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

      {/* Main Content Area */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activeTab === 'diff' && numericMrIid ? (
          <div className="flex-1 overflow-hidden p-3">
            <MRDiffViewer
              mrIid={numericMrIid}
              projectPath={selectedMr?.project_path}
              webUrl={taskMrs.find((m) => m.iid === numericMrIid)?.web_url}
              hasConflict={Boolean(
                selectedMr?.has_conflicts ||
                  selectedMr?.merge_status === 'cannot_be_merged' ||
                  selectedMr?.detailed_merge_status === 'conflict'
              )}
              taskId={selectedTask.id}
              targetBranch={selectedMr?.target_branch}
              mrTitle={selectedMr?.title}
            />
          </div>
        ) : activeTab === 'pipeline' && numericMrIid ? (
          <div className="flex-1 overflow-hidden p-3">
            <PipelineViewer
              mrIid={numericMrIid}
              taskId={selectedTask.id}
              projectPath={selectedMr?.project_path || taskMrs[0]?.project_path}
            />
          </div>
        ) : (
          <div className="flex-1 overflow-auto p-4 space-y-6">
            {/* Meta Info */}
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <User className="w-4 h-4 text-slate-500" />
                <span className="text-slate-400">Solicitante:</span>
                <span className="font-medium text-slate-200">{selectedTask.creator.username}</span>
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
                      styleClass = 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50';
                    } else if (tName === 'cr-back-end-ok' || tName === 'cr-backend-ok' || tName === 'cr-back-ok') {
                      styleClass = 'bg-purple-950/90 text-purple-300 border-purple-500/50';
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

            {/* Description */}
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

            {/* Merge Requests */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Merge Requests ({selectedTask.mr_urls?.length || 0})
              </h3>
              <MRList taskId={selectedTask.id} />
            </div>

            {/* Pipeline Viewer inline under Merge Requests */}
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
        )}
      </div>
    </div>
  );
};
