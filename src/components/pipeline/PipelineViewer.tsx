import React, { useState } from 'react';
import { useMRPipeline } from '../../hooks/entities/useMRs';
import { useReturnToCorrectionForPipeline } from '../../hooks/entities/useCRActions';
import type { PipelineJob, PipelineStatus } from '../../types/mr';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Slash,
  AlertTriangle,
  PlayCircle,
  ExternalLink,
  RotateCw,
  GitBranch,
  GitCommit,
  User,
  Activity,
  Layers,
  RotateCcw,
  Loader2,
} from 'lucide-react';

interface PipelineViewerProps {
  mrIid: number;
  projectPath?: string;
  taskId?: string;
}

export const PipelineViewer: React.FC<PipelineViewerProps> = ({ mrIid, projectPath, taskId }) => {
  const { pipeline, isLoading, isError, refetch } = useMRPipeline(mrIid, projectPath);
  const returnToCorrectionMutation = useReturnToCorrectionForPipeline();
  const [returnSuccessMsg, setReturnSuccessMsg] = useState<string | null>(null);

  const handleReturnToCorrection = async () => {
    if (!taskId) return;
    try {
      await returnToCorrectionMutation.mutateAsync({
        taskId,
        comment: 'Corrigir pipeline front-end',
      });
      setReturnSuccessMsg('Tarefa enviada para Correção no ClickUp com mensagem "Corrigir pipeline front-end"!');
      setTimeout(() => setReturnSuccessMsg(null), 5000);
    } catch (_) {}
  };

  if (isLoading || (!pipeline && !isError)) {
    return (
      <div
        className="h-full flex flex-col items-center justify-center p-8 text-slate-400 gap-3"
        data-testid="pipeline-loading"
      >
        <Clock className="w-8 h-8 animate-spin text-blue-400" />
        <span className="text-xs font-medium">Carregando informações da Pipeline do MR #{mrIid}...</span>
      </div>
    );
  }

  if (isError || !pipeline) {
    return (
      <div
        className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-900 border border-slate-800 rounded-lg text-rose-400 gap-3"
        data-testid="pipeline-error"
      >
        <XCircle className="w-8 h-8 text-rose-500" />
        <div>
          <p className="text-sm font-semibold">Falha ao carregar a Pipeline do MR #{mrIid}</p>
          <p className="text-xs text-slate-500 mt-1">
            Não foi possível recuperar o estado dos estágios e jobs do GitLab.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 transition-colors"
        >
          <RotateCw className="w-3.5 h-3.5" /> Tentar Novamente
        </button>
      </div>
    );
  }

  // Ordenação dos jobs em ordem cronológica (do primeiro ao último por ID)
  const sortedJobs = [...(pipeline.jobs || [])].sort((a, b) => a.id - b.id);

  // Agrupamento dos jobs por estágios (stages) na ordem de execução
  const stagesMap: Record<string, PipelineJob[]> = {};
  const stageOrder: string[] = [];

  sortedJobs.forEach((job) => {
    const stageName = job.stage || 'other';
    if (!stagesMap[stageName]) {
      stagesMap[stageName] = [];
      stageOrder.push(stageName);
    }
    stagesMap[stageName].push(job);
  });

  const failedJobs = (pipeline.jobs || []).filter((j) => j.status === 'failed');
  const runningJobs = (pipeline.jobs || []).filter((j) => j.status === 'running');
  const successJobs = (pipeline.jobs || []).filter((j) => j.status === 'success');
  const totalJobs = (pipeline.jobs || []).length;

  const formatDuration = (seconds?: number) => {
    if (!seconds || seconds <= 0) return null;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const getStatusBadge = (status: PipelineStatus) => {
    switch (status) {
      case 'success':
        return {
          bg: 'bg-emerald-950/80 text-emerald-300 border-emerald-600/50',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
          label: 'Passou (Success)',
        };
      case 'failed':
        return {
          bg: 'bg-rose-950/80 text-rose-300 border-rose-600/50',
          icon: <XCircle className="w-4 h-4 text-rose-400" />,
          label: 'Falhou (Failed)',
        };
      case 'running':
        return {
          bg: 'bg-amber-950/80 text-amber-300 border-amber-600/50',
          icon: <Clock className="w-4 h-4 animate-spin text-amber-400" />,
          label: 'Em Execução',
        };
      case 'canceled':
      case 'skipped':
        return {
          bg: 'bg-slate-800 text-slate-400 border-slate-700',
          icon: <Slash className="w-4 h-4 text-slate-500" />,
          label: status === 'canceled' ? 'Cancelado' : 'Ignorado',
        };
      case 'manual':
        return {
          bg: 'bg-blue-950/80 text-blue-300 border-blue-600/50',
          icon: <PlayCircle className="w-4 h-4 text-blue-400" />,
          label: 'Manual',
        };
      default:
        return {
          bg: 'bg-slate-800 text-slate-300 border-slate-700',
          icon: <Activity className="w-4 h-4 text-slate-400" />,
          label: status,
        };
    }
  };

  const globalBadge = getStatusBadge(pipeline.status);

  return (
    <div
      className="h-full flex flex-col bg-slate-900 border border-slate-800 rounded-lg overflow-hidden"
      data-testid="pipeline-viewer"
    >
      {/* Header Bar */}
      <div className="p-4 border-b border-slate-800 bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border ${globalBadge.bg}`}
            data-testid="pipeline-global-status"
          >
            {globalBadge.icon}
            <span>{globalBadge.label}</span>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
            <span className="text-slate-500">Pipeline</span>
            <span className="font-bold text-blue-400">#{pipeline.id}</span>
          </div>

          {pipeline.ref && (
            <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700/60 font-mono">
              <GitBranch className="w-3.5 h-3.5 text-slate-500" />
              <span>{pipeline.ref}</span>
            </div>
          )}

          {pipeline.sha && (
            <div className="flex items-center gap-1 text-xs text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700/60 font-mono">
              <GitCommit className="w-3.5 h-3.5 text-slate-500" />
              <span>{pipeline.sha.slice(0, 8)}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {pipeline.user && (
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mr-2">
              <User className="w-3.5 h-3.5 text-slate-500" />
              <span>{pipeline.user.name || pipeline.user.username}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded border border-slate-700 transition-colors"
            title="Atualizar dados da Pipeline"
            data-testid="refresh-pipeline-btn"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </button>

          {pipeline.web_url && (
            <a
              href={pipeline.web_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded border border-slate-700 transition-colors"
            >
              <span>Abrir no GitLab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Failure Warning Banner */}
      {pipeline.status === 'failed' && failedJobs.length > 0 && (
        <div className="bg-rose-950/40 border-b border-rose-900/60 p-3 px-4 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>Atenção:</strong> A pipeline falhou em {failedJobs.length} {failedJobs.length === 1 ? 'job' : 'jobs'}:{' '}
              <strong className="underline">{failedJobs.map((j) => j.name).join(', ')}</strong>
            </span>
          </div>

          {taskId && (
            <button
              type="button"
              onClick={handleReturnToCorrection}
              disabled={returnToCorrectionMutation.isPending}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded text-xs font-semibold shadow-md transition-colors disabled:opacity-50"
              data-testid="pipeline-return-to-correction-btn"
            >
              {returnToCorrectionMutation.isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Enviando para Correção...</span>
                </>
              ) : (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retornar para Correção ("Corrigir pipeline front-end")</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {returnSuccessMsg && (
        <div className="bg-emerald-950/80 border-b border-emerald-800/80 p-2.5 px-4 text-xs text-emerald-300 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{returnSuccessMsg}</span>
        </div>
      )}

      {/* Pipeline Summary Bar */}
      <div className="px-4 py-2 bg-slate-950/20 border-b border-slate-800/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1 text-slate-300 font-medium">
            <Layers className="w-3.5 h-3.5 text-slate-500" />
            <span>Estágios: {stageOrder.length}</span>
          </span>
          <span>Jobs Totais: <strong className="text-slate-200">{totalJobs}</strong></span>
          <span className="text-emerald-400">Passou: {successJobs.length}</span>
          {failedJobs.length > 0 && <span className="text-rose-400 font-bold">Falhou: {failedJobs.length}</span>}
          {runningJobs.length > 0 && <span className="text-amber-400">Em Execução: {runningJobs.length}</span>}
        </div>

        {pipeline.duration && (
          <div className="flex items-center gap-1.5 text-slate-400 font-mono">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Duração total: <strong>{formatDuration(pipeline.duration)}</strong></span>
          </div>
        )}
      </div>

      {/* Pipeline Stage Flow Graph Area */}
      <div className="flex-1 overflow-x-auto overflow-y-auto p-5 bg-slate-950/40">
        {stageOrder.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500 italic">
            Nenhum job registrado para esta pipeline.
          </div>
        ) : (
          <div className="flex items-start gap-4 min-w-max pb-2">
            {stageOrder.map((stageName, idx) => {
              const jobs = stagesMap[stageName];
              const isLastStage = idx === stageOrder.length - 1;
              const hasFailedJob = jobs.some((j) => j.status === 'failed');
              const hasRunningJob = jobs.some((j) => j.status === 'running');
              const allSuccess = jobs.every((j) => j.status === 'success');

              return (
                <React.Fragment key={stageName}>
                  {/* Stage Column Card */}
                  <div
                    className={`w-64 shrink-0 rounded-lg border bg-slate-900/90 shadow-lg overflow-hidden transition-all ${
                      hasFailedJob
                        ? 'border-rose-800/80 shadow-rose-950/20'
                        : hasRunningJob
                        ? 'border-amber-800/80 shadow-amber-950/20'
                        : allSuccess
                        ? 'border-emerald-800/50 shadow-emerald-950/10'
                        : 'border-slate-800'
                    }`}
                    data-testid={`stage-card-${stageName}`}
                  >
                    {/* Stage Header */}
                    <div className="p-3 bg-slate-950/60 border-b border-slate-800/80 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-slate-200 capitalize tracking-wide">
                          {stageName}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                          {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
                        </span>
                      </div>

                      {hasFailedJob ? (
                        <span title="Estágio com falha">
                          <XCircle className="w-4 h-4 text-rose-400" />
                        </span>
                      ) : hasRunningJob ? (
                        <span title="Estágio em execução">
                          <Clock className="w-4 h-4 animate-spin text-amber-400" />
                        </span>
                      ) : allSuccess ? (
                        <span title="Estágio concluído">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        </span>
                      ) : null}
                    </div>

                    {/* Jobs List */}
                    <div className="p-2 space-y-2">
                      {jobs.map((job) => {
                        const jobBadge = getStatusBadge(job.status);
                        const durationText = formatDuration(job.duration);

                        return (
                          <div
                            key={job.id}
                            className={`p-2.5 rounded-md border transition-all text-xs flex items-center justify-between gap-2 ${
                              job.status === 'failed'
                                ? 'bg-rose-950/30 border-rose-800/60 text-rose-200'
                                : job.status === 'running'
                                ? 'bg-amber-950/30 border-amber-800/60 text-amber-200 animate-pulse'
                                : job.status === 'success'
                                ? 'bg-slate-950/40 border-slate-800/80 text-slate-300 hover:border-slate-700'
                                : 'bg-slate-950/20 border-slate-800/40 text-slate-400'
                            }`}
                            data-testid={`job-item-${job.id}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="shrink-0">{jobBadge.icon}</span>
                              <span className="font-mono font-medium truncate text-[11px]" title={job.name}>
                                {job.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {durationText && (
                                <span className="text-[10px] font-mono text-slate-400 bg-slate-950/60 px-1.5 py-0.5 rounded border border-slate-800/60">
                                  {durationText}
                                </span>
                              )}
                              {job.web_url && (
                                <a
                                  href={job.web_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-slate-400 hover:text-slate-100 transition-colors p-0.5"
                                  title="Ver log do Job no GitLab"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Visual Arrow Connector between stages */}
                  {!isLastStage && (
                    <div className="self-center flex items-center justify-center text-slate-700 py-8 px-1">
                      <div className="w-6 h-0.5 bg-slate-800 relative flex items-center justify-end">
                        <div className="w-0 h-0 border-y-4 border-y-transparent border-l-[6px] border-l-slate-600"></div>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
